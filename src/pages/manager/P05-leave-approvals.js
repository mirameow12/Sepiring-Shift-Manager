
// P05 Leave and MC (UC10).
// Manager page for reviewing and deciding staff leave requests.

import { db } from '../../firebase.js';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';

import {
  COL,
  SHIFTS,
  LEAVE_TYPES,
  STATUS,
} from '../../services/collections.js';

import { sendNotification } from '../../services/notify.js';

import {
  esc,
  chip,
  pageHeader,
  loading,
  emptyState,
  errorState,
  toast,
} from '../../services/ui.js';

import { fromISO, shortDate } from '../../services/dates.js';

import './P05-leave-approvals.css';

const TYPE_LABELS = {
  AL: 'Annual Leave',
  EL: 'Emergency Leave',
  MC: 'Medical Leave',
};

function formatDateRange(start, end) {
  if (!start || !end) return 'Date not provided';

  if (start === end) return shortDate(fromISO(start));

  return `${shortDate(fromISO(start))} – ${shortDate(fromISO(end))}`;
}

function safeUrl(value) {
  if (!value) return '';

  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function formatSubmittedAt(value) {
  if (!value?.toDate) return 'Recently submitted';

  return value.toDate().toLocaleString('en-MY', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function getAffectedShifts(request, assignments, staffMap) {
  const staff = staffMap.get(request.staffId);

  return assignments.filter((assignment) => (
    assignment.staffId === request.staffId &&
    assignment.date >= request.startDate &&
    assignment.date <= request.endDate &&
    (!staff || assignment.outletId === staff.outletId)
  )).sort((a, b) => a.date.localeCompare(b.date));
}

function renderShiftList(shifts) {
  if (!shifts.length) {
    return '<p class="muted small">No scheduled shifts found during this leave period.</p>';
  }

  return `
    <div class="p05-shift-list">
      ${shifts.map((shift) => {
        const details = SHIFTS[shift.shiftType];

        return `
          <div class="p05-shift">
            <span>${esc(shortDate(fromISO(shift.date)))}</span>
            <strong>${esc(details?.label || shift.shiftType)}</strong>
            <span class="muted small">${esc(details?.time || '')}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

function renderSlip(slipData, slipUrl) {
  // New requests: display the Base64 image saved in Firestore.
  if (
    typeof slipData === 'string' &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(slipData)
  ) {
    return `
      <div class="p05-slip">
        <img
          src="${slipData}"
          alt="Medical certificate attachment"
          loading="lazy"
        >
        <a href="${slipData}" target="_blank" rel="noopener noreferrer">
          View attached MC slip
        </a>
      </div>
    `;
  }

  // Older requests: continue supporting Firebase Storage URLs.
  const url = safeUrl(slipUrl);

  if (url) {
    return `
      <div class="p05-slip">
        <img
          src="${esc(url)}"
          alt="Medical certificate attachment"
          onerror="this.style.display='none'"
        >
        <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">
          View attached MC slip
        </a>
      </div>
    `;
  }

  return '<p class="muted small">No MC slip attached.</p>';
}

function renderRequest(request, staffMap, assignments, busyIds) {
  const staff = staffMap.get(request.staffId);
  const name = staff?.name || request.staffId;
  const position = staff?.position || 'Staff member';

  const shifts = getAffectedShifts(request, assignments, staffMap);
  const isPending = request.status === STATUS.pending;
  const isBusy = busyIds.has(request.id);

  return `
    <article class="card p05-request">
      <div class="p05-request-top">
        <div>
          <h2>${esc(name)}</h2>
          <p class="muted small">${esc(position)} · ${esc(request.staffId)}</p>
        </div>
        ${chip(request.status)}
      </div>

      <div class="p05-details">
        <div>
          <span class="p05-label">Leave type</span>
          <strong>${esc(TYPE_LABELS[request.type] || request.type || 'Unknown')}</strong>
        </div>

        <div>
          <span class="p05-label">Leave dates</span>
          <strong>${esc(formatDateRange(request.startDate, request.endDate))}</strong>
        </div>

        <div>
          <span class="p05-label">Submitted</span>
          <strong>${esc(formatSubmittedAt(request.submittedAt))}</strong>
        </div>
      </div>

      <div class="p05-section">
        <span class="p05-label">Reason</span>
        <p>${esc(request.reason || 'No reason provided.')}</p>
      </div>

      ${request.type === 'MC' ? `
        <div class="p05-section">
          <span class="p05-label">Medical certificate</span>
          ${renderSlip(request.slipData, request.slipUrl)}
        </div>
      ` : ''}

      <div class="p05-section">
        <div class="p05-section-heading">
          <strong>Affected shifts</strong>
          <span class="muted small">${shifts.length} shift(s)</span>
        </div>
        ${renderShiftList(shifts)}
      </div>

      ${request.status === STATUS.rejected && request.decisionReason ? `
        <div class="p05-decision-note">
          <strong>Rejection reason</strong>
          <p>${esc(request.decisionReason)}</p>
        </div>
      ` : ''}

      ${isPending ? `
        <div class="p05-actions">
          <button class="btn ok" data-action="approve"
            data-id="${esc(request.id)}" ${isBusy ? 'disabled' : ''}>
            ${isBusy ? 'Processing...' : 'Approve'}
          </button>

          <button class="btn2 danger" data-action="reject"
            data-id="${esc(request.id)}" ${isBusy ? 'disabled' : ''}>
            Reject
          </button>
        </div>
      ` : ''}

      ${request.status === STATUS.approved ? `
        <div class="p05-actions">
          <button class="btn2" data-action="cover"
            data-id="${esc(request.id)}">
            Find cover
          </button>
        </div>
      ` : ''}
    </article>
  `;
}

export default {
  title: 'Leave and MC',

  render(el, { profile }) {
    let requests = [];
    let staff = [];
    let assignments = [];

    let activeTab = 'Pending';
    let activeFilter = 'All';
    let loadingRequests = true;
    let loadingStaff = true;
    let loadingAssignments = true;
    let rejectingRequestId = null;
    let error = null;
    const busyIds = new Set();

    const staffMap = () => new Map(staff.map((person) => [person.id, person]));

    function renderPage() {
      const ready = !loadingRequests && !loadingStaff && !loadingAssignments;

      if (!profile?.outletId) {
        el.innerHTML = `
          ${pageHeader('Leave and MC', 'UC10')}
          <div class="card error">
            Your manager profile does not have an outlet ID.
          </div>
        `;
        return;
      }

      const outletStaffIds = new Set(
        staff
          .filter((person) => person.outletId === profile.outletId)
          .map((person) => person.id)
      );

      const outletRequests = requests.filter((request) =>
        outletStaffIds.has(request.staffId)
      );

      const tabRequests = outletRequests.filter((request) =>
        activeTab === 'Pending'
          ? request.status === STATUS.pending
          : [STATUS.approved, STATUS.rejected].includes(request.status)
      );

      const filteredRequests = tabRequests.filter((request) =>
        activeFilter === 'All' || request.type === activeFilter
      );

      const pendingCount = outletRequests.filter(
        (request) => request.status === STATUS.pending
      ).length;

      el.innerHTML = `
        ${pageHeader('Leave and MC', 'UC10 · Review staff leave requests')}

        <section class="p05-summary">
          <div class="card p05-summary-card">
            <span class="muted small">Pending requests</span>
            <strong>${pendingCount}</strong>
          </div>
          <div class="card p05-summary-card">
            <span class="muted small">Total requests</span>
            <strong>${outletRequests.length}</strong>
          </div>
        </section>

        <section class="card p05-controls">
          <div class="seg">
            <button class="${activeTab === 'Pending' ? 'on' : ''}"
              data-action="tab" data-value="Pending">
              Pending (${pendingCount})
            </button>

            <button class="${activeTab === 'History' ? 'on' : ''}"
              data-action="tab" data-value="History">
              History
            </button>
          </div>

          <label class="lbl">
            Filter by leave type
            <select class="inp" id="p05-filter">
              <option value="All" ${activeFilter === 'All' ? 'selected' : ''}>All leave types</option>
              <option value="AL" ${activeFilter === 'AL' ? 'selected' : ''}>Annual Leave</option>
              <option value="EL" ${activeFilter === 'EL' ? 'selected' : ''}>Emergency Leave</option>
              <option value="MC" ${activeFilter === 'MC' ? 'selected' : ''}>Medical Leave (MC)</option>
            </select>
          </label>
        </section>

        ${error ? errorState(error) : ''}

        ${!ready ? loading('Loading leave requests and staff information...') : `
          <div class="p05-list-heading">
            <h2>${activeTab} requests</h2>
            <span class="muted small">${filteredRequests.length} result(s)</span>
          </div>

          ${filteredRequests.length
            ? filteredRequests.map((request) =>
                renderRequest(request, staffMap(), assignments, busyIds)
              ).join('')
            : emptyState(
                activeTab === 'Pending'
                  ? 'There are no pending leave requests.'
                  : 'No completed leave requests found.'
              )
          }
        `}
      `;
    }

    async function decideRequest(requestId, decision, reason = '') {
      if (busyIds.has(requestId)) return;

      const request = requests.find((item) => item.id === requestId);
      if (!request) return;

      busyIds.add(requestId);
      renderPage();

      try {
        const staffRecord = staffMap().get(request.staffId);

        if (!staffRecord || staffRecord.outletId !== profile.outletId) {
          throw new Error('This request does not belong to your outlet.');
        }

        if (decision === STATUS.approved) {
          await runTransaction(db, async (transaction) => {
            const leaveRef = doc(db, COL.leaveRequests, requestId);
            const leaveSnap = await transaction.get(leaveRef);

            if (!leaveSnap.exists()) {
              throw new Error('Leave request no longer exists.');
            }

            const latestLeave = leaveSnap.data();

            if (latestLeave.status !== STATUS.pending) {
              throw new Error('This request has already been processed.');
            }

            const assignmentQuery = query(
              collection(db, COL.assignments),
              where('staffId', '==', latestLeave.staffId)
            );

            const assignmentSnap = await transaction.get(assignmentQuery);

            const affected = assignmentSnap.docs.filter((assignmentDoc) => {
              const assignment = assignmentDoc.data();

              return (
                assignment.outletId === profile.outletId &&
                assignment.date >= latestLeave.startDate &&
                assignment.date <= latestLeave.endDate
              );
            });

            if (affected.length > 490) {
              throw new Error('Too many affected shifts to process in one transaction.');
            }

            // All transaction reads are completed before writes.
            transaction.update(leaveRef, {
              status: STATUS.approved,
              decidedAt: serverTimestamp(),
              decisionReason: '',
            });

            affected.forEach((assignmentDoc) => {
              const assignment = assignmentDoc.data();

              const coverRef = doc(collection(db, COL.coverRequests));

              transaction.delete(assignmentDoc.ref);

              transaction.set(coverRef, {
                outletId: assignment.outletId,
                date: assignment.date,
                shiftType: assignment.shiftType,
                reason: `Staff leave approved: ${staffRecord.name}`,
                status: STATUS.open,
                assignedTo: null,
                leaveId: requestId,
                createdAt: serverTimestamp(),
              });
            });
          });

          await sendNotification(
            request.staffId,
            `Your ${TYPE_LABELS[request.type] || 'leave'} request has been approved.`,
            '#/staff/requests'
          );

          toast('Leave request approved.');
        } else {
          await runTransaction(db, async (transaction) => {
            const leaveRef = doc(db, COL.leaveRequests, requestId);
            const leaveSnap = await transaction.get(leaveRef);

            if (!leaveSnap.exists()) {
              throw new Error('Leave request no longer exists.');
            }

            if (leaveSnap.data().status !== STATUS.pending) {
              throw new Error('This request has already been processed.');
            }

            transaction.update(leaveRef, {
              status: STATUS.rejected,
              decidedAt: serverTimestamp(),
              decisionReason: reason,
            });
          });

          await sendNotification(
            request.staffId,
            `Your ${TYPE_LABELS[request.type] || 'leave'} request has been rejected. Reason: ${reason}`,
            '#/staff/requests'
          );

          toast('Leave request rejected.');
        }
      } catch (err) {
        console.error(err);
        toast(`Unable to process request: ${err.message}`);
      } finally {
        busyIds.delete(requestId);
        renderPage();
      }
    }

    function handleClick(event) {
      const button = event.target.closest('[data-action]');
      if (!button || !el.contains(button)) return;

      const action = button.dataset.action;
      const id = button.dataset.id;

      if (action === 'tab') {
        activeTab = button.dataset.value;
        renderPage();
        return;
      }

      if (action === 'cover') {
        window.location.hash = '#/manager/cover';
        return;
      }

      if (action === 'approve') {
        const confirmed = window.confirm(
          'Approve this leave request? Existing shifts during the leave period will be removed and cover requests will be created.'
        );

        if (confirmed) decideRequest(id, STATUS.approved);
        return;
      }

      
      if (action === 'reject') {
          rejectingRequestId = id;
          showRejectModal();
        }
    }

    function handleFilterChange(event) {
      if (event.target.id !== 'p05-filter') return;

      activeFilter = event.target.value;
      renderPage();
    }
    function showRejectModal() {
      const modal = document.createElement('div');
      modal.className = 'p05-modal-overlay';

      modal.innerHTML = `
        <div class="p05-modal">
          <h3>Reject Leave Request</h3>
          <p>Please provide a reason for rejecting this leave request.</p>

          <label class="lbl" for="p05-reject-reason">
            Rejection reason
          </label>

          <textarea
            id="p05-reject-reason"
            class="inp"
            rows="4"
            placeholder="Enter your reason here..."
          ></textarea>

          <div class="p05-modal-actions">
            <button type="button" class="btn2" id="p05-cancel-reject">
              Cancel
            </button>
            <button type="button" class="btn" id="p05-confirm-reject">
              Confirm Rejection
            </button>
          </div>
        </div>
      `;

      document.body.appendChild(modal);

      const reasonInput = modal.querySelector('#p05-reject-reason');

      modal.querySelector('#p05-cancel-reject').addEventListener('click', () => {
        modal.remove();
        rejectingRequestId = null;
      });

      modal.querySelector('#p05-confirm-reject').addEventListener('click', async () => {
        const reason = reasonInput.value.trim();

        if (!reason) {
          toast('Please provide a rejection reason.');
          reasonInput.focus();
          return;
        }

        const requestId = rejectingRequestId;
        modal.remove();
        rejectingRequestId = null;

        await decideRequest(requestId, STATUS.rejected, reason);
      });

      reasonInput.focus();
    }

    el.addEventListener('click', handleClick);
    el.addEventListener('change', handleFilterChange);

    renderPage();

    const unsubscribers = [];

    unsubscribers.push(
      onSnapshot(
        collection(db, COL.leaveRequests),
        (snapshot) => {
          requests = snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          }));
          loadingRequests = false;
          error = null;
          renderPage();
        },
        (err) => {
          loadingRequests = false;
          error = err;
          renderPage();
        }
      )
    );

    unsubscribers.push(
      onSnapshot(
        collection(db, COL.staff),
        (snapshot) => {
          staff = snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          }));
          loadingStaff = false;
          renderPage();
        },
        (err) => {
          loadingStaff = false;
          error = err;
          renderPage();
        }
      )
    );

    unsubscribers.push(
      onSnapshot(
        query(
          collection(db, COL.assignments),
          where('outletId', '==', profile.outletId)
        ),
        (snapshot) => {
          assignments = snapshot.docs.map((item) => ({
            id: item.id,
            ...item.data(),
          }));
          loadingAssignments = false;
          renderPage();
        },
        (err) => {
          loadingAssignments = false;
          error = err;
          renderPage();
        }
      )
    );

    // Stop listeners when the user navigates away.
    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      el.removeEventListener('click', handleClick);
      el.removeEventListener('change', handleFilterChange);
    };
  },
};
