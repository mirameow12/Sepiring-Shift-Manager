// P04 Swap approvals (UC08).
import './P04-swap-approvals.css';
import { db } from '../../firebase.js';
import {
  collection, query, where, getDocs, onSnapshot,
  updateDoc, doc, writeBatch, serverTimestamp,
} from 'firebase/firestore';
import { COL, SHIFTS, STATUS } from '../../services/collections.js';
import { sendNotification } from '../../services/notify.js';
import { esc, chip, pageHeader, toast, loading, emptyState, errorState } from '../../services/ui.js';
import { shortDate, timeLabel } from '../../services/dates.js';

function shiftLabel(code) {
  return SHIFTS[code]?.label || code || '—';
}

function firstNameOf(fullName, fallbackId) {
  const name = (fullName || '').trim();
  return name ? name.split(/\s+/)[0] : (fallbackId || 'Staff');
}

function colleagueChip(colleagueStatus, colFirst) {
  if (colleagueStatus === 'Agreed') return chip(`${colFirst} agreed`, 'ok');
  if (colleagueStatus === 'Declined') return chip(`${colFirst} declined`, 'err');
  return chip(`Waiting for ${colFirst} to agree`, 'warn');
}

export default {
  title: 'Swap approvals',
  render(el) {
    el.innerHTML = `
      ${pageHeader('Swap approvals', 'Colleagues agree first, then you approve. Both staff are notified of your decision.')}
      <div class="p04-tabs" role="tablist" aria-label="Swap request views">
        <button type="button" role="tab" id="tab-pending" class="on" aria-selected="true">Pending</button>
        <button type="button" role="tab" id="tab-history" aria-selected="false">History</button>
      </div>
      <div id="swap-list" class="stack">${loading()}</div>`;

    const listEl = el.querySelector('#swap-list');
    const tabPending = el.querySelector('#tab-pending');
    const tabHistory = el.querySelector('#tab-history');

    let activeTab = 'pending';
    let swaps = [];
    let staffMap = new Map();
    let assignmentsByDate = new Map();
    let rejectingId = null;
    let busyId = null;
    let loadedSwaps = false;
    let loadError = null;

    const staffName = (id) => staffMap.get(id)?.name || id || 'Unknown';
    const isARM = (id) => /assistant restaurant manager|\barm\b/i.test(staffMap.get(id)?.position || '');

    function conflictChip(swap) {
      if (swap.status !== STATUS.pending || swap.colleagueStatus !== 'Agreed') return '';
      const dayAssigns = assignmentsByDate.get(swap.date);
      if (!dayAssigns || !dayAssigns.length) return chip('No conflict after swap', 'ok');

      const dayShort = shortDate(swap.date).split(' ')[0];
      for (const code of [swap.requesterShift, swap.colleagueShift]) {
        const currentShift = dayAssigns.filter((a) => a.shiftType === code);
        const hadARM = currentShift.some((a) => isARM(a.staffId));
        if (!hadARM) continue;

        const afterStaffIds = currentShift
          .map((a) => {
            if (a.staffId === swap.requesterId) return swap.colleagueId;
            if (a.staffId === swap.colleagueId) return swap.requesterId;
            return a.staffId;
          });
        const hasARMAfter = afterStaffIds.some((id) => isARM(id));
        if (!hasARMAfter) {
          return chip(`${dayShort} ${shiftLabel(code)} would have no ARM`, 'warn');
        }
      }
      return chip('No conflict after swap', 'ok');
    }

    function updateTabButtons() {
      const pendingCount = swaps.filter((s) => s.status === STATUS.pending).length;
      tabPending.textContent = `Pending (${pendingCount})`;
      tabHistory.textContent = 'History';
      tabPending.classList.toggle('on', activeTab === 'pending');
      tabHistory.classList.toggle('on', activeTab === 'history');
      tabPending.setAttribute('aria-selected', String(activeTab === 'pending'));
      tabHistory.setAttribute('aria-selected', String(activeTab === 'history'));
    }

    function draw() {
      updateTabButtons();
      if (loadError) {
        listEl.innerHTML = errorState(loadError);
        return;
      }
      if (!loadedSwaps) {
        listEl.innerHTML = loading();
        return;
      }

      const visible = swaps.filter((s) =>
        activeTab === 'pending' ? s.status === STATUS.pending : s.status !== STATUS.pending
      );

      if (!visible.length) {
        listEl.innerHTML = emptyState(
          activeTab === 'pending' ? 'No pending swap requests.' : 'No past swap decisions yet.'
        );
        return;
      }

      listEl.innerHTML = visible.map((s) => {
        const reqName = staffName(s.requesterId);
        const colName = staffName(s.colleagueId);
        const reqFirst = firstNameOf(reqName, s.requesterId);
        const colFirst = firstNameOf(colName, s.colleagueId);
        const dateStr = s.date ? shortDate(s.date) : '—';
        const isPending = s.status === STATUS.pending;
        const canApprove = isPending && s.colleagueStatus === 'Agreed' && busyId !== s.id;
        const isBusy = busyId === s.id;
        const showRejectForm = isPending && rejectingId === s.id;
        const showRejectBtn = isPending && s.colleagueStatus !== 'Waiting' && !showRejectForm;

        return `
          <article class="card p04-card${showRejectForm ? ' rejecting' : ''}" data-id="${esc(s.id)}">
            <div class="p04-row">
              <div class="p04-info">
                <div class="p04-title-line">
                  <h2>${esc(reqName)} ↔ ${esc(colName)}</h2>
                  ${chip(s.status || STATUS.pending)}
                </div>

                <div class="small">
                  ${esc(dateStr)} · ${esc(reqFirst)}: ${esc(shiftLabel(s.requesterShift))} → ${esc(shiftLabel(s.colleagueShift))} · ${esc(colFirst)}: ${esc(shiftLabel(s.colleagueShift))} → ${esc(shiftLabel(s.requesterShift))}
                </div>

                ${s.reason ? `<div class="muted small">Reason: ${esc(s.reason)}</div>` : ''}

                <div class="p04-meta-line">
                  ${colleagueChip(s.colleagueStatus, colFirst)}
                  ${conflictChip(s)}
                  ${s.submittedAt ? `<span class="muted small">Submitted ${esc(timeLabel(s.submittedAt))}</span>` : ''}
                </div>

                ${!isPending && s.decisionReason ? `
                  <div class="small" style="margin-top:4px;">
                    <span class="muted">Decision note:</span> ${esc(s.decisionReason)}
                  </div>` : ''}
                ${!isPending && s.decidedAt ? `
                  <div class="muted small">Decided ${esc(timeLabel(s.decidedAt))}</div>` : ''}
              </div>

              ${isPending && !showRejectForm ? `
                <div class="p04-actions">
                  ${showRejectBtn ? `
                    <button type="button" class="btn2 danger" data-action="open-reject" data-id="${esc(s.id)}" ${isBusy ? 'disabled' : ''}>
                      Reject
                    </button>` : ''}
                  <button type="button" class="btn ok" data-action="approve" data-id="${esc(s.id)}" ${canApprove ? '' : 'disabled'}>
                    ${isBusy ? 'Saving…' : 'Approve swap'}
                  </button>
                </div>` : ''}
            </div>

            ${showRejectForm ? `
              <form class="p04-reject-form" data-id="${esc(s.id)}">
                <label class="lbl">
                  Reason for rejecting (sent to both staff)
                  <textarea class="inp" name="reason" rows="2" placeholder="e.g. Sunday closing needs an Assistant Restaurant Manager on shift." required></textarea>
                </label>
                <div class="p04-reject-actions">
                  <button type="button" class="btn2" data-action="cancel-reject" ${isBusy ? 'disabled' : ''}>Cancel</button>
                  <button type="submit" class="btn danger" ${isBusy ? 'disabled' : ''}>${isBusy ? 'Rejecting…' : 'Confirm reject'}</button>
                </div>
              </form>` : ''}
          </article>`;
      }).join('');
    }

    async function approveSwap(swap) {
      if (swap.colleagueStatus !== 'Agreed') return;
      busyId = swap.id;
      draw();
      try {
        const snap = await getDocs(query(collection(db, COL.assignments), where('date', '==', swap.date)));
        const docsOnDate = snap.docs.map((d) => ({ id: d.id, ref: d.ref, ...d.data() }));
        const reqAssign = docsOnDate.find((a) => a.staffId === swap.requesterId);
        const colAssign = docsOnDate.find((a) => a.staffId === swap.colleagueId);

        if (!reqAssign || !colAssign) {
          toast('Could not find both shift assignments for that date.');
          busyId = null;
          draw();
          return;
        }

        const batch = writeBatch(db);
        const newReqDocId = `${colAssign.scheduleId}_${swap.requesterId}_${swap.date}`;
        const newColDocId = `${reqAssign.scheduleId}_${swap.colleagueId}_${swap.date}`;

        const { id: _rId, ref: _rRef, ...reqData } = reqAssign;
        const { id: _cId, ref: _cRef, ...colData } = colAssign;

        batch.set(doc(db, COL.assignments, newReqDocId), { ...colData, staffId: swap.requesterId });
        batch.set(doc(db, COL.assignments, newColDocId), { ...reqData, staffId: swap.colleagueId });

        if (reqAssign.id !== newReqDocId && reqAssign.id !== newColDocId) {
          batch.delete(reqAssign.ref);
        }
        if (colAssign.id !== newReqDocId && colAssign.id !== newColDocId) {
          batch.delete(colAssign.ref);
        }

        batch.update(doc(db, COL.swapRequests, swap.id), {
          status: STATUS.approved,
          decidedAt: serverTimestamp(),
          decisionReason: '',
        });

        await batch.commit();

        await sendNotification(
          [swap.requesterId, swap.colleagueId],
          `Your shift swap on ${shortDate(swap.date)} (${staffName(swap.requesterId)} ↔ ${staffName(swap.colleagueId)}) was approved.`,
          '#/staff/schedule'
        );

        toast('Swap approved and schedules updated.');
      } catch (err) {
        toast(`Failed to approve: ${err.message}`);
      } finally {
        busyId = null;
        draw();
      }
    }

    async function rejectSwap(swap, reason) {
      busyId = swap.id;
      draw();
      try {
        await updateDoc(doc(db, COL.swapRequests, swap.id), {
          status: STATUS.rejected,
          decidedAt: serverTimestamp(),
          decisionReason: reason,
        });

        await sendNotification(
          [swap.requesterId, swap.colleagueId],
          `Your shift swap on ${shortDate(swap.date)} was rejected: ${reason}`,
          '#/staff/requests'
        );

        rejectingId = null;
        toast('Swap rejected.');
      } catch (err) {
        toast(`Failed to reject: ${err.message}`);
      } finally {
        busyId = null;
        draw();
      }
    }

    tabPending.addEventListener('click', () => {
      activeTab = 'pending';
      rejectingId = null;
      draw();
    });

    tabHistory.addEventListener('click', () => {
      activeTab = 'history';
      rejectingId = null;
      draw();
    });

    listEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      const swap = swaps.find((s) => s.id === id);

      if (action === 'approve' && swap) {
        approveSwap(swap);
      } else if (action === 'open-reject' && swap) {
        rejectingId = id;
        draw();
        listEl.querySelector(`.p04-reject-form[data-id="${CSS.escape(id)}"] textarea[name="reason"]`)?.focus();
      } else if (action === 'cancel-reject') {
        rejectingId = null;
        draw();
      }
    });

    listEl.addEventListener('submit', (e) => {
      const form = e.target.closest('.p04-reject-form');
      if (!form) return;
      e.preventDefault();
      const id = form.dataset.id;
      const swap = swaps.find((s) => s.id === id);
      const reason = form.elements.reason.value.trim();
      if (!swap || !reason) {
        toast('Please enter a reason for rejection.');
        return;
      }
      rejectSwap(swap, reason);
    });

    const stopStaff = onSnapshot(collection(db, COL.staff), (snap) => {
      staffMap = new Map(snap.docs.map((d) => [d.id, { id: d.id, ...d.data() }]));
      draw();
    }, (err) => {
      loadError = err;
      draw();
    });

    const stopAssignments = onSnapshot(collection(db, COL.assignments), (snap) => {
      const byDate = new Map();
      for (const d of snap.docs) {
        const data = { id: d.id, ...d.data() };
        if (!byDate.has(data.date)) byDate.set(data.date, []);
        byDate.get(data.date).push(data);
      }
      assignmentsByDate = byDate;
      draw();
    });

    const stopSwaps = onSnapshot(collection(db, COL.swapRequests), (snap) => {
      swaps = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.submittedAt?.toMillis?.() || 0) - (a.submittedAt?.toMillis?.() || 0));
      loadedSwaps = true;
      loadError = null;
      draw();
    }, (err) => {
      loadError = err;
      draw();
    });

    return () => {
      stopStaff();
      stopAssignments();
      stopSwaps();
    };
  },
};
