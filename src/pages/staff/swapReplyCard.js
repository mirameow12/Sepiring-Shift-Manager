// Shared "Needs reply" swap card for P10 Home and P14 My requests (UC07).
import './swapReplyCard.css';
import { db } from '../../firebase.js';
import {
  collection, query, where, getDocs, onSnapshot, updateDoc, doc, serverTimestamp,
} from 'firebase/firestore';
import { COL, SHIFTS, STATUS } from '../../services/collections.js';
import { sendNotification } from '../../services/notify.js';
import { esc, chip, toast, errorState } from '../../services/ui.js';
import { shortDate } from '../../services/dates.js';

function shiftLabel(code) {
  return SHIFTS[code]?.label || code || '—';
}

function shiftTime(code) {
  return SHIFTS[code]?.time ? ` (${SHIFTS[code].time})` : '';
}

export function renderSwapReplyCard(swap, requesterName, busy = false) {
  const reqLabel = `${shiftLabel(swap.requesterShift)}${shiftTime(swap.requesterShift)}`;
  const myLabel = shiftLabel(swap.colleagueShift);
  const dateStr = swap.date ? shortDate(swap.date) : 'that day';

  return `
    <article class="card swap-reply-card" data-swap-id="${esc(swap.id)}">
      <div class="swap-reply-head">
        <strong>From ${esc(requesterName)}</strong>
        ${chip('Needs reply', 'warn')}
      </div>
      <p class="swap-reply-msg">
        Take their ${esc(dateStr)} ${esc(reqLabel)}, and they take your ${esc(myLabel)} that day?
      </p>
      ${swap.reason ? `<p class="muted small swap-reply-reason">Reason: ${esc(swap.reason)}</p>` : ''}
      <div class="swap-reply-actions">
        <button type="button" class="btn2" data-swap-reply="Declined" data-id="${esc(swap.id)}" ${busy ? 'disabled' : ''}>
          Decline
        </button>
        <button type="button" class="btn ok" data-swap-reply="Agreed" data-id="${esc(swap.id)}" ${busy ? 'disabled' : ''}>
          ${busy ? 'Saving…' : 'I agree'}
        </button>
      </div>
    </article>`;
}

export async function respondToSwap(swap, profile, decision) {
  const agreed = decision === 'Agreed';
  await updateDoc(doc(db, COL.swapRequests, swap.id), {
    colleagueStatus: agreed ? 'Agreed' : 'Declined',
    colleagueRespondedAt: serverTimestamp(),
  });

  const dateStr = swap.date ? shortDate(swap.date) : '';
  if (agreed) {
    await sendNotification(
      [swap.requesterId],
      `${profile.name} agreed to your shift swap on ${dateStr}. Waiting for manager approval.`,
      '#/staff/requests'
    );
    const mgrSnap = await getDocs(query(collection(db, COL.staff), where('appRole', '==', 'manager')));
    const mgrIds = mgrSnap.docs.map((d) => d.id);
    if (mgrIds.length) {
      await sendNotification(
        mgrIds,
        `Shift swap on ${dateStr} is ready for your approval.`,
        '#/manager/swaps'
      );
    }
    toast('Swap agreed. Waiting for manager approval.');
  } else {
    await sendNotification(
      [swap.requesterId],
      `${profile.name} declined your shift swap on ${dateStr}.`,
      '#/staff/requests'
    );
    toast('Swap declined.');
  }
}

/**
 * Mounts live "Needs reply" swap cards into containerEl for the signed-in colleague.
 * Returns an unsubscribe function to stop Firestore listeners on page leave.
 */
export function mountSwapReplyCards(containerEl, profile, { heading = '' } = {}) {
  let swaps = [];
  let staffMap = new Map();
  let busyId = null;
  let loadError = null;

  const draw = () => {
    if (loadError) {
      containerEl.innerHTML = errorState(loadError);
      return;
    }
    if (!swaps.length) {
      containerEl.innerHTML = '';
      return;
    }
    const cardsHtml = swaps.map((s) => {
      const name = staffMap.get(s.requesterId)?.name || s.requesterId || 'Colleague';
      return renderSwapReplyCard(s, name, busyId === s.id);
    }).join('');
    containerEl.innerHTML = `${heading ? `<h2>${esc(heading)}</h2>` : ''}${cardsHtml}`;
  };

  containerEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-swap-reply]');
    if (!btn || busyId) return;
    const swap = swaps.find((s) => s.id === btn.dataset.id);
    if (!swap) return;

    busyId = swap.id;
    draw();
    try {
      await respondToSwap(swap, profile, btn.dataset.swapReply);
    } catch (err) {
      toast(`Failed to send reply: ${err.message}`);
    } finally {
      busyId = null;
      draw();
    }
  });

  const stopStaff = onSnapshot(collection(db, COL.staff), (snap) => {
    staffMap = new Map(snap.docs.map((d) => [d.id, d.data()]));
    draw();
  });

  const q = query(
    collection(db, COL.swapRequests),
    where('colleagueId', '==', profile.id),
    where('colleagueStatus', '==', 'Waiting')
  );

  const stopSwaps = onSnapshot(q, (snap) => {
    swaps = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((s) => !s.status || s.status === STATUS.pending)
      .sort((a, b) => (b.submittedAt?.toMillis?.() || 0) - (a.submittedAt?.toMillis?.() || 0));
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
}
