import './P15-relief-requests.css';
import { db } from '../../firebase.js';
import {
  collection, query, where, getDocs, getDoc, onSnapshot, updateDoc, doc, serverTimestamp,
} from 'firebase/firestore';
import { COL, SHIFTS, STATUS } from '../../services/collections.js';
import { sendNotification } from '../../services/notify.js';
import { esc, chip, toast, loading, emptyState, errorState, pageHeader } from '../../services/ui.js';
import { requestTabs } from '../../layouts/staffLayout.js';
import { toISO, shortDate } from '../../services/dates.js';

function dayLabel(date) {
  return date === toISO(new Date()) ? `Today, ${shortDate(date)}` : shortDate(date);
}

export default {
  title: 'Relief requests',
  render(el, { profile }) {
    let staff = [];
    let outlets = {};
    let myShifts = [];
    let items = [];
    let busy = false;

    const outletName = (id) => outlets[id] || id;
    const managerOf = (outletId) => staff.find((p) => p.outletId === outletId && p.appRole === 'manager');

    el.innerHTML = `
      <p class="muted small p15-who">Signed in as ${esc(profile.name)} · ${esc(profile.position || '')} · ${esc(outletName(profile.outletId))}</p>
      ${pageHeader('Relief requests')}
      ${requestTabs('/staff/relief')}
      <div class="stack" id="p15">${loading()}</div>`;
    const box = el.querySelector('#p15');

    async function loadBasics() {
      const [staffSnap, outletSnap, shiftSnap] = await Promise.all([
        getDocs(collection(db, COL.staff)),
        getDocs(collection(db, COL.outlets)),
        getDocs(query(collection(db, COL.assignments), where('staffId', '==', profile.id))),
      ]);
      staff = staffSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      outlets = Object.fromEntries(outletSnap.docs.map((d) => [d.id, d.data().name || d.id]));
      myShifts = shiftSnap.docs.map((d) => d.data());
      const who = el.querySelector('.p15-who');
      if (who) who.textContent = `Signed in as ${profile.name} · ${profile.position || ''} · ${outletName(profile.outletId)}`;
    }

    async function withCovers(requests) {
      const covers = await Promise.all(requests.map((r) => getDoc(doc(db, COL.coverRequests, r.coverId))));
      return requests.map((r, i) => ({ ...r, cover: covers[i].exists() ? { id: covers[i].id, ...covers[i].data() } : null }));
    }

    function stateOf(item) {
      const c = item.cover;
      const today = toISO(new Date());
      if (!c) return { label: 'No longer needed', kind: 'mute', text: 'This shift was removed.' };
      const takenByOther = c.status === STATUS.covered && c.assignedTo !== profile.id;
      if (item.status === STATUS.awaiting) {
        if (takenByOther || c.date < today) return { label: 'No longer needed', kind: 'mute', text: 'Someone else covered the shift first.' };
        return { label: 'Needs reply', kind: 'warn', needsReply: true };
      }
      if (item.status === STATUS.accepted) {
        if (c.assignedTo === profile.id) return { label: 'Accepted', kind: 'ok', text: `Assigned by the ${outletName(c.outletId)} manager.` };
        if (takenByOther) return { label: 'No longer needed', kind: 'mute', text: 'Someone else covered the shift first.' };
        return { label: 'Accepted', kind: 'ok', text: 'Waiting for the manager to assign you.' };
      }
      if (item.status === STATUS.declined) {
        return { label: 'Declined', kind: 'mute', text: item.note ? `Your note: “${item.note}”` : 'You declined this request.' };
      }
      return { label: item.status, kind: 'info', text: '' };
    }

    function freeCheck(cover) {
      const clash = myShifts.find((a) => a.date === cover.date);
      if (!clash) {
        return `<p class="p15-free ok">You are free at that time: no shift at ${esc(outletName(profile.outletId))}.</p>`;
      }
      return `<p class="p15-free warn">You already have a ${esc(SHIFTS[clash.shiftType]?.label || clash.shiftType)} shift at ${esc(outletName(clash.outletId))} that day.</p>`;
    }

    function openCard(item) {
      const c = item.cover;
      const s = SHIFTS[c.shiftType];
      const m = managerOf(c.outletId);
      const asked = m ? `${m.name}, ${m.position || 'Restaurant Manager'}${m.phone ? ` · ${m.phone}` : ''}` : `${outletName(c.outletId)} manager`;
      return `<article class="card p15-open">
        <div class="p15-top"><h2>Cover a shift at ${esc(outletName(c.outletId))}</h2>${chip('Needs reply', 'warn')}</div>
        <dl class="p15-facts">
          <dt>Date</dt><dd><strong>${esc(dayLabel(c.date))}</strong></dd>
          <dt>Shift</dt><dd><strong>${esc(s ? `${s.label} · ${s.time}` : c.shiftType)}</strong></dd>
          <dt>Outlet</dt><dd>${esc(outletName(c.outletId))}</dd>
          <dt>Asked by</dt><dd>${esc(asked)}</dd>
        </dl>
        ${freeCheck(c)}
        <label class="lbl">Note to the manager (optional)
          <input class="inp" id="note-${esc(item.id)}" maxlength="200" placeholder="e.g. I can be there by 9:15 am">
        </label>
        <div class="p15-btns">
          <button type="button" class="btn2" data-answer="${esc(item.id)}" data-status="${STATUS.declined}">Decline</button>
          <button type="button" class="btn ok" data-answer="${esc(item.id)}" data-status="${STATUS.accepted}">Accept</button>
        </div>
      </article>`;
    }

    function pastCard(item, st) {
      const c = item.cover;
      const title = c
        ? `${outletName(c.outletId)} · ${shortDate(c.date)} · ${SHIFTS[c.shiftType]?.label || c.shiftType}`
        : 'Relief request';
      return `<article class="card p15-past">
        <div class="p15-top"><strong>${esc(title)}</strong>${chip(st.label, st.kind)}</div>
        <p class="muted small">${esc(st.text)}</p>
      </article>`;
    }

    function draw() {
      if (!items.length) {
        box.innerHTML = emptyState('No relief requests yet. When another outlet needs cover, it will appear here.');
        return;
      }
      const sorted = [...items].sort((a, b) => (b.sentAt?.toMillis?.() || 0) - (a.sentAt?.toMillis?.() || 0));
      const open = sorted.filter((i) => stateOf(i).needsReply);
      const past = sorted.filter((i) => !stateOf(i).needsReply);
      box.innerHTML = `
        ${open.length ? open.map(openCard).join('') : emptyState('No requests need your reply right now.')}
        ${past.length ? `<h2 class="p15-h">Earlier requests</h2>${past.map((i) => pastCard(i, stateOf(i))).join('')}` : ''}`;
    }

    async function answer(id, status) {
      const item = items.find((i) => i.id === id);
      if (!item || !item.cover) return;
      const note = (el.querySelector(`#note-${CSS.escape(id)}`)?.value || '').trim();
      await updateDoc(doc(db, COL.reliefRequests, id), { status, note, respondedAt: serverTimestamp() });
      const c = item.cover;
      const m = managerOf(c.outletId);
      if (m) {
        const verb = status === STATUS.accepted ? 'accepted' : 'declined';
        const when = `${dayLabel(c.date)}, ${SHIFTS[c.shiftType]?.label} (${SHIFTS[c.shiftType]?.time})`;
        await sendNotification([m.id], `${profile.name} ${verb} the relief request for ${when}.${note ? ` Note: ${note}` : ''}`, `#/manager/cover?id=${c.id}`);
      }
      toast(status === STATUS.accepted ? 'Accepted. The manager will confirm the shift.' : 'Declined. The manager has been told.');
    }

    box.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-answer]');
      if (!btn || busy) return;
      busy = true;
      box.querySelectorAll(`[data-answer="${CSS.escape(btn.dataset.answer)}"]`).forEach((b) => { b.disabled = true; });
      try { await answer(btn.dataset.answer, btn.dataset.status); } catch (err) { box.insertAdjacentHTML('afterbegin', errorState(err)); }
      busy = false;
    });

    let stop = null;
    (async () => {
      try {
        await loadBasics();
        stop = onSnapshot(
          query(collection(db, COL.reliefRequests), where('reliefStaffId', '==', profile.id)),
          async (snap) => {
            try {
              items = await withCovers(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
              draw();
            } catch (err) { box.innerHTML = errorState(err); }
          },
          (err) => { box.innerHTML = errorState(err); },
        );
      } catch (err) { box.innerHTML = errorState(err); }
    })();

    return () => { if (stop) stop(); };
  },
};
