// P10 Home (UC05). The staff member's start page: today's shift, next shift,
// swap requests waiting for their reply, quick links and the latest notifications.
// Only shifts from Published schedules are shown (DATA-MODEL.md, "Rules to remember").
import './P10-home.css';
import { db } from '../../firebase.js';
import { collection, query, where, onSnapshot, updateDoc, doc, arrayUnion } from 'firebase/firestore';
import { COL, SHIFTS, LEAVE_TYPES, STATUS } from '../../services/collections.js';
import { esc, chip, loading, errorState } from '../../services/ui.js';
import { toISO, addDays, mondayOf, shortDate, timeLabel } from '../../services/dates.js';
import { mountSwapReplyCards } from './swapReplyCard.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function greeting(now) {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

export default {
  title: 'Home',
  render(el, { profile }) {
    const now = new Date();
    const today = toISO(now);
    const thisMonday = mondayOf(now);
    const mondays = [toISO(thisMonday), toISO(addDays(thisMonday, 7))];
    const firstName = (profile.name || '').split(' ')[0] || profile.name || '';

    // Live data, filled by the listeners below.
    let myShifts = null;
    let leaves = null;
    let schedules = null;
    let outlets = {};
    let notes = null;
    let failed = null;

    el.innerHTML = `
      <header class="p10-hello">
        <p class="muted small">${esc(`${DAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`)}</p>
        <h1>${esc(greeting(now))}${firstName ? `, ${esc(firstName)}` : ''}</h1>
      </header>
      <div class="stack">
        <section id="p10-shifts" aria-label="Your shifts">${loading()}</section>
        <section id="p10-reply" class="stack" aria-live="polite"></section>
        <nav class="p10-links" aria-label="Quick links">
          <a class="card p10-link" href="#/staff/swap"><strong>Request swap</strong><span class="muted small">Trade a shift with a colleague</span></a>
          <a class="card p10-link" href="#/staff/leave"><strong>Apply leave / MC</strong><span class="muted small">Annual, emergency or medical</span></a>
        </nav>
        <section aria-labelledby="p10-notes-h">
          <div class="p10-sec-head">
            <h2 id="p10-notes-h">Latest notifications</h2>
            <a href="#/staff/notifications" class="small">See all</a>
          </div>
          <div id="p10-notes">${loading()}</div>
        </section>
      </div>`;

    const shiftsBox = el.querySelector('#p10-shifts');
    const notesBox = el.querySelector('#p10-notes');

    const fail = (err) => {
      failed = err;
      drawShifts();
    };

    const published = (a) => schedules[a.scheduleId]?.status === 'Published';

    function shiftText(a) {
      const s = SHIFTS[a.shiftType] || { label: a.shiftType, time: '' };
      const away = a.outletId && a.outletId !== profile.outletId;
      return `<strong class="p10-shift-name">${esc(s.label)}</strong>
        <span class="muted">${esc(s.time)}</span>
        ${a.isCover ? `<span class="small">${chip('Cover', 'info')}${away ? ` at ${esc(outlets[a.outletId] || a.outletId)}` : ''}</span>` : ''}`;
    }

    function drawShifts() {
      if (failed) { shiftsBox.innerHTML = errorState(failed); return; }
      if (!myShifts || !leaves || !schedules) { shiftsBox.innerHTML = loading(); return; }

      const mine = myShifts.filter(published).sort((a, b) => a.date.localeCompare(b.date));
      const todayShifts = mine.filter((a) => a.date === today);
      const next = mine.find((a) => a.date > today);
      const leaveToday = leaves.find((l) => today >= l.startDate && today <= l.endDate);
      const homeThisWeek = schedules[`${profile.outletId}_${mondays[0]}`];

      let todayHtml;
      if (todayShifts.length) {
        todayHtml = todayShifts.map((a) => `<div class="p10-today-shift ${esc(a.shiftType)}">${shiftText(a)}</div>`).join('');
      } else if (leaveToday) {
        todayHtml = `<div class="p10-today-shift LEAVE"><strong class="p10-shift-name">On leave</strong><span class="muted">${esc(LEAVE_TYPES[leaveToday.type] || leaveToday.type)}</span></div>`;
      } else if (homeThisWeek?.status === 'Published') {
        todayHtml = `<div class="p10-today-shift OFF"><strong class="p10-shift-name">Rest day</strong><span class="muted">Enjoy your day off</span></div>`;
      } else {
        todayHtml = `<div class="p10-today-shift OFF"><strong class="p10-shift-name">No schedule yet</strong><span class="muted">This week is not published yet</span></div>`;
      }

      const nextHtml = next
        ? `<div class="p10-next"><span class="muted small">Next shift</span><span><strong>${esc(shortDate(next.date))}</strong> · ${esc(SHIFTS[next.shiftType]?.label || next.shiftType)}, ${esc(SHIFTS[next.shiftType]?.time || '')}${next.isCover ? ' · Cover' : ''}</span></div>`
        : `<div class="p10-next"><span class="muted small">Next shift</span><span class="muted">No more shifts published yet</span></div>`;

      shiftsBox.innerHTML = `
        <article class="card p10-today">
          <div class="p10-sec-head"><h2>Today</h2><a href="#/staff/schedule" class="small">Full schedule</a></div>
          ${todayHtml}
          ${nextHtml}
        </article>`;
    }

    function drawNotes() {
      if (!notes) { notesBox.innerHTML = loading(); return; }
      if (!notes.length) { notesBox.innerHTML = '<p class="muted small p10-none">No notifications yet.</p>'; return; }
      notesBox.innerHTML = `<div class="card p10-notes">${notes.slice(0, 2).map((n) => {
        const unread = !(n.readBy || []).includes(profile.id);
        return `<a class="p10-note${unread ? ' unread' : ''}" href="${esc(n.link || '#/staff/notifications')}" data-id="${esc(n.id)}">
          ${unread ? '<span class="p10-dot" aria-label="Unread"></span>' : ''}
          <span class="p10-note-text">${esc(n.message)}<span class="muted small">${esc(timeLabel(n.sentAt))}</span></span>
        </a>`;
      }).join('')}</div>`;
    }

    // Opening a notification from Home marks it as read, the same as on P09.
    notesBox.addEventListener('click', (e) => {
      const a = e.target.closest('a[data-id]');
      if (!a) return;
      updateDoc(doc(db, COL.notifications, a.dataset.id), { readBy: arrayUnion(profile.id) }).catch(() => {});
    });

    // Each query filters on one field only, so Firestore needs no extra index.
    const stops = [
      onSnapshot(query(collection(db, COL.assignments), where('staffId', '==', profile.id)), (snap) => {
        myShifts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        drawShifts();
      }, fail),
      onSnapshot(query(collection(db, COL.leaveRequests), where('staffId', '==', profile.id)), (snap) => {
        leaves = snap.docs.map((d) => d.data()).filter((l) => l.status === STATUS.approved);
        drawShifts();
      }, fail),
      onSnapshot(query(collection(db, COL.schedules), where('weekStart', 'in', mondays)), (snap) => {
        schedules = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
        drawShifts();
      }, fail),
      onSnapshot(collection(db, COL.outlets), (snap) => {
        outlets = Object.fromEntries(snap.docs.map((d) => [d.id, d.data().name || d.id]));
        drawShifts();
      }, fail),
      onSnapshot(query(collection(db, COL.notifications), where('to', 'array-contains', profile.id)), (snap) => {
        notes = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.sentAt?.toMillis?.() || 0) - (a.sentAt?.toMillis?.() || 0));
        drawNotes();
      }, (err) => { notesBox.innerHTML = errorState(err); }),
      // Swap requests waiting for my reply (Alya's shared card, also used on P14).
      mountSwapReplyCards(el.querySelector('#p10-reply'), profile, { heading: 'Needs your reply' }),
    ];

    return () => stops.forEach((stop) => stop());
  },
};