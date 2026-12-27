// P12 Request a swap (UC06).
import './P12-request-swap.css';
import { db } from '../../firebase.js';
import {
  collection, query, where, getDocs, addDoc, serverTimestamp,
} from 'firebase/firestore';
import { COL, SHIFTS, STATUS } from '../../services/collections.js';
import { sendNotification } from '../../services/notify.js';
import { esc, pageHeader, toast, loading, emptyState, errorState } from '../../services/ui.js';
import { shortDate, toISO } from '../../services/dates.js';
import { requestTabs } from '../../layouts/staffLayout.js';

export default {
  title: 'Request a swap',
  async render(el, { profile, go }) {
    el.innerHTML = `
      ${pageHeader('Request a swap')}
      ${requestTabs('/staff/swap')}
      <div id="p12-body" class="stack">${loading()}</div>`;

    const bodyEl = el.querySelector('#p12-body');

    let myShifts = [];
    let colleagues = [];
    let dateAssignments = new Map(); // date -> Map<staffId, assignment>

    try {
      const today = toISO(new Date());
      const [schedSnap, staffSnap, assignSnap] = await Promise.all([
        getDocs(query(collection(db, COL.schedules), where('status', '==', 'Published'))),
        getDocs(collection(db, COL.staff)),
        getDocs(query(collection(db, COL.assignments), where('date', '>=', today))),
      ]);

      const publishedScheduleIds = new Set(schedSnap.docs.map((d) => d.id));

      const allStaff = staffSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      colleagues = allStaff
        .filter((s) =>
          s.id !== profile.id &&
          s.isRostered &&
          s.status !== 'Deactivated' &&
          (!profile.outletId || s.outletId === profile.outletId)
        )
        .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

      const upcomingPublished = assignSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((a) => publishedScheduleIds.has(a.scheduleId));

      for (const a of upcomingPublished) {
        if (!dateAssignments.has(a.date)) dateAssignments.set(a.date, new Map());
        dateAssignments.get(a.date).set(a.staffId, a);
      }

      myShifts = upcomingPublished
        .filter((a) => a.staffId === profile.id)
        .sort((a, b) => a.date.localeCompare(b.date));
    } catch (err) {
      bodyEl.innerHTML = errorState(err);
      return;
    }

    if (!myShifts.length) {
      bodyEl.innerHTML = emptyState('You have no upcoming shifts in published schedules.');
      return;
    }

    if (!colleagues.length) {
      bodyEl.innerHTML = emptyState('No eligible colleagues found in your outlet.');
      return;
    }

    let selectedDate = myShifts[0].date;
    let selectedColId = colleagues[0].id;
    let reasonText = '';
    let submitError = '';
    let submitting = false;

    function getValidation() {
      const myAssign = myShifts.find((s) => s.date === selectedDate);
      const colleague = colleagues.find((c) => c.id === selectedColId);
      const colAssign = dateAssignments.get(selectedDate)?.get(selectedColId);

      if (!myAssign || !colleague) {
        return { ok: false, blockMsg: 'Please pick a shift and a colleague.', myAssign, colleague, colAssign };
      }
      if (!colAssign) {
        return {
          ok: false,
          blockMsg: `${colleague.name} is not scheduled (off or on leave) on ${shortDate(selectedDate)}. Pick someone else.`,
          myAssign, colleague, colAssign,
        };
      }
      if (colAssign.shiftType === myAssign.shiftType) {
        const label = SHIFTS[myAssign.shiftType]?.label || myAssign.shiftType;
        return {
          ok: false,
          blockMsg: `${colleague.name} is also on ${label} that day. Pick someone else.`,
          myAssign, colleague, colAssign,
        };
      }
      return { ok: true, blockMsg: '', myAssign, colleague, colAssign };
    }

    function draw() {
      const { ok, blockMsg, myAssign, colleague, colAssign } = getValidation();
      const firstName = (colleague?.name || '').split(' ')[0] || 'Your colleague';
      const myShift = SHIFTS[myAssign?.shiftType];
      const colShift = SHIFTS[colAssign?.shiftType];
      const errorToShow = blockMsg || submitError;

      bodyEl.innerHTML = `
        <form class="card stack" id="swap-form" novalidate>
          <label class="lbl">
            Which shift do you want to swap?
            <select class="inp" name="date" id="swap-date">
              ${myShifts.map((s) => {
                const label = SHIFTS[s.shiftType]?.label || s.shiftType;
                return `<option value="${esc(s.date)}" ${s.date === selectedDate ? 'selected' : ''}>
                  ${esc(shortDate(s.date))} · ${esc(label)}
                </option>`;
              }).join('')}
            </select>
          </label>

          <label class="lbl">
            Swap with
            <select class="inp" name="colleague" id="swap-colleague">
              ${colleagues.map((c) => `
                <option value="${esc(c.id)}" ${c.id === selectedColId ? 'selected' : ''}>
                  ${esc(c.name)}
                </option>
              `).join('')}
            </select>
          </label>

          ${ok && myShift && colShift ? `
            <div class="p12-preview">
              <strong>What changes on ${esc(shortDate(selectedDate))}</strong>
              <span>You: ${esc(myShift.label)} → <strong>${esc(colShift.label)}</strong> (${esc(colShift.time)})</span>
              <span>${esc(firstName)}: ${esc(colShift.label)} → <strong>${esc(myShift.label)}</strong> (${esc(myShift.time)})</span>
            </div>` : ''}

          <label class="lbl">
            Reason
            <textarea class="inp" name="reason" id="swap-reason" rows="3" placeholder="e.g. Class at UiTM in the evening" required>${esc(reasonText)}</textarea>
          </label>

          <p class="p12-note">
            ${esc(firstName)} agrees first, then the manager approves. You’ll get a notification at each step.
          </p>

          <button type="submit" class="btn wide" ${(!ok || submitting) ? 'disabled' : ''}>
            ${submitting ? 'Sending…' : 'Send swap request'}
          </button>
        </form>

        ${errorToShow ? `<p class="form-error" role="alert">${esc(errorToShow)}</p>` : ''}`;

      bodyEl.querySelector('#swap-date').addEventListener('change', (e) => {
        selectedDate = e.target.value;
        submitError = '';
        draw();
      });

      bodyEl.querySelector('#swap-colleague').addEventListener('change', (e) => {
        selectedColId = e.target.value;
        submitError = '';
        draw();
      });

      bodyEl.querySelector('#swap-reason').addEventListener('input', (e) => {
        reasonText = e.target.value;
        if (submitError) submitError = '';
      });

      bodyEl.querySelector('#swap-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const check = getValidation();
        if (!check.ok) return;

        const reason = reasonText.trim();
        if (!reason) {
          submitError = 'Please enter a reason for the swap.';
          draw();
          bodyEl.querySelector('#swap-reason')?.focus();
          return;
        }

        submitting = true;
        submitError = '';
        draw();

        try {
          await addDoc(collection(db, COL.swapRequests), {
            requesterId: profile.id,
            colleagueId: check.colleague.id,
            date: check.myAssign.date,
            requesterShift: check.myAssign.shiftType,
            colleagueShift: check.colAssign.shiftType,
            reason,
            colleagueStatus: 'Waiting',
            colleagueRespondedAt: null,
            status: STATUS.pending,
            submittedAt: serverTimestamp(),
            decidedAt: null,
            decisionReason: '',
          });

          await sendNotification(
            [check.colleague.id],
            `${profile.name} asked you to swap shifts on ${shortDate(check.myAssign.date)}.`,
            '#/staff/requests'
          );

          toast('Swap request sent.');
          go('/staff/requests');
        } catch (err) {
          submitting = false;
          submitError = err?.message || 'Could not send swap request.';
          draw();
        }
      });
    }

    draw();
  },
};
