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

function shiftText(code) {
  const s = SHIFTS[code];
  return s ? `${s.label} (${code}) · ${s.time}` : (code || '—');
}

function colleagueChip(colleagueStatus) {
  if (colleagueStatus === 'Agreed') return chip('Colleague agreed', 'ok');
  if (colleagueStatus === 'Declined') return chip('Colleague declined', 'err');
  return chip('Waiting for colleague', 'warn');
}

export default {
  title: 'Swap approvals',
  render(el) {
    el.innerHTML = `
      ${pageHeader('Swap approvals', 'Review shift swap requests after both staff agree.')}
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
    let rejectingId = null;
    let busyId = null;
    let loadedSwaps = false;
    let loadError = null;

    const staffName = (id) => staffMap.get(id)?.name || id || 'Unknown';

    function updateTabButtons() {
      const pendingCount = swaps.filter((s) => s.status === STATUS.pending).length;
      const historyCount = swaps.length - pendingCount;
      tabPending.textContent = `Pending (${pendingCount})`;
      tabHistory.textContent = `History (${historyCount})`;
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
        const dateStr = s.date ? shortDate(s.date) : '—';
        const isPending = s.status === STATUS.pending;
        const canApprove = isPending && s.colleagueStatus === 'Agreed' && busyId !== s.id;
        const isBusy = busyId === s.id;
        const showRejectForm = isPending && rejectingId === s.id;

        return `
          <article class="card p04-card" data-id="${esc(s.id)}">
            <div class="p04-head">
              <div class="p04-title">
                <h2>${esc(reqName)} ↔ ${esc(colName)}</h2>
                <span class="muted small">${esc(dateStr)}${s.submittedAt ? ` · Requested ${esc(timeLabel(s.submittedAt))}` : ''}</span>
              </div>
              <div class="p04-chips">
                ${colleagueChip(s.colleagueStatus)}
                ${chip(s.status || STATUS.pending)}
              </div>
            </div>

            <div class="p04-shifts">
              <div class="p04-shift-item">
                <span class="muted small">${esc(reqName)} (${esc(s.requesterId)})</span>
                <span><strong>${esc(shiftText(s.requesterShift))}</strong> → ${esc(shiftText(s.colleagueShift))}</span>
              </div>
              <div class="p04-shift-item">
                <span class="muted small">${esc(colName)} (${esc(s.colleagueId)})</span>
                <span><strong>${esc(shiftText(s.colleagueShift))}</strong> → ${esc(shiftText(s.requesterShift))}</span>
              </div>
            </div>

            <p class="small" style="margin:0;">
              <span class="muted">Reason:</span> ${esc(s.reason || '—')}
            </p>

            ${!isPending && s.decisionReason ? `
              <p class="small" style="margin:0;">
                <span class="muted">Decision note:</span> ${esc(s.decisionReason)}
              </p>` : ''}

            ${!isPending && s.decidedAt ? `
              <p class="muted small" style="margin:0;">Decided ${esc(timeLabel(s.decidedAt))}</p>` : ''}

            ${isPending ? `
              <div class="p04-actions">
                <button type="button" class="btn ok" data-action="approve" data-id="${esc(s.id)}" ${canApprove ? '' : 'disabled'}>
                  ${isBusy ? 'Saving…' : 'Approve swap'}
                </button>
                <button type="button" class="btn2 danger" data-action="open-reject" data-id="${esc(s.id)}" ${isBusy ? 'disabled' : ''}>
                  Reject
                </button>
                ${s.colleagueStatus !== 'Agreed'
                  ? `<span class="muted small">${s.colleagueStatus === 'Declined' ? 'Colleague declined this swap.' : 'Approve is enabled once colleague agrees.'}</span>`
                  : ''}
              </div>` : ''}

            ${showRejectForm ? `
              <form class="p04-reject-form" data-id="${esc(s.id)}">
                <label class="lbl">
                  Reason for rejection
                  <input class="inp" type="text" name="reason" placeholder="e.g. Minimum opening staff needed" required />
                </label>
                <div class="p04-actions">
                  <button type="submit" class="btn danger" ${isBusy ? 'disabled' : ''}>${isBusy ? 'Rejecting…' : 'Confirm reject'}</button>
                  <button type="button" class="btn2" data-action="cancel-reject" ${isBusy ? 'disabled' : ''}>Cancel</button>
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
        // Find both staff assignments on the swap date so we can exchange their staffId.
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
        listEl.querySelector(`.p04-reject-form[data-id="${CSS.escape(id)}"] input[name="reason"]`)?.focus();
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
      stopSwaps();
    };
  },
};
