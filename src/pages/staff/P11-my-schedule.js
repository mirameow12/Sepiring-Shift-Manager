// P11 My schedule (UC05). Staff see their own shifts for this week or next week.
// Only weeks whose schedule is Published are shown (DATA-MODEL.md, "Rules to remember").
// Cover shifts at other outlets (assigned in P06 / accepted in P15) are shown too, marked "Cover".
import './P11-my-schedule.css';
import { db } from '../../firebase.js';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { COL, SHIFTS, LEAVE_TYPES, STATUS } from '../../services/collections.js';
import { esc, chip, loading, errorState, pageHeader } from '../../services/ui.js';
import { toISO, addDays, mondayOf, weekDates, shortDate, weekLabel } from '../../services/dates.js';

// '09:00' -> 9, '22:00' -> 22
const hourOf = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h + m / 60;
};
const shiftHours = (code) => (SHIFTS[code] ? hourOf(SHIFTS[code].end) - hourOf(SHIFTS[code].start) : 0);

export default {
  title: 'My schedule',
  render(el, { profile }) {
    const thisMonday = mondayOf(new Date());
    const mondays = [toISO(thisMonday), toISO(addDays(thisMonday, 7))];
    let week = 0; // 0 = this week, 1 = next week

    // Live data, filled by the listeners below.
    let myShifts = null; // all my assignments
    let leaves = null; // my approved leave
    let schedules = null; // { scheduleId: schedule } for this week and next week
    let outlets = {}; // { OUTLET-A: 'Sepiring Mid Valley' }
    let failed = null;

    el.innerHTML = `
      ${pageHeader('My schedule')}
      <div class="seg p11-seg" role="tablist" aria-label="Week">
        <button type="button" role="tab" data-week="0">This week</button>
        <button type="button" role="tab" data-week="1">Next week</button>
      </div>
      <div class="stack" id="p11">${loading()}</div>`;
    const box = el.querySelector('#p11');

    el.querySelector('.p11-seg').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-week]');
      if (!btn) return;
      week = Number(btn.dataset.week);
      draw();
    });

    const fail = (err) => {
      failed = err;
      draw();
    };

    // Listeners stay open while the page is shown, so a shift the manager changes appears straight away.
    // Each query filters on one field only, so Firestore needs no extra index.
    const stops = [
      onSnapshot(query(collection(db, COL.assignments), where('staffId', '==', profile.id)), (snap) => {
        myShifts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        draw();
      }, fail),
      onSnapshot(query(collection(db, COL.leaveRequests), where('staffId', '==', profile.id)), (snap) => {
        leaves = snap.docs.map((d) => d.data()).filter((l) => l.status === STATUS.approved);
        draw();
      }, fail),
      onSnapshot(query(collection(db, COL.schedules), where('weekStart', 'in', mondays)), (snap) => {
        schedules = Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
        draw();
      }, fail),
      onSnapshot(collection(db, COL.outlets), (snap) => {
        outlets = Object.fromEntries(snap.docs.map((d) => [d.id, d.data().name || d.id]));
        draw();
      }, fail),
    ];

    function leaveOn(date) {
      return leaves.find((l) => date >= l.startDate && date <= l.endDate) || null;
    }

    function draw() {
      el.querySelectorAll('.p11-seg button').forEach((b) => {
        const on = Number(b.dataset.week) === week;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', String(on));
      });

      if (failed) { box.innerHTML = errorState(failed); return; }
      if (!myShifts || !leaves || !schedules) { box.innerHTML = loading(); return; }

      const monday = mondays[week];
      const dates = weekDates(addDays(thisMonday, 7 * week)).map(toISO);
      const today = toISO(new Date());
      const home = schedules[`${profile.outletId}_${monday}`];
      const homePublished = home?.status === 'Published';

      // Only shifts from published schedules, in this week.
      const shown = myShifts.filter((a) => dates.includes(a.date) && schedules[a.scheduleId]?.status === 'Published');

      let html = `<p class="muted small p11-range">${esc(weekLabel(addDays(thisMonday, 7 * week)))}</p>`;

      if (!homePublished) {
        html += `<div class="card p11-wait">
          <strong>${week === 0 ? 'This week' : 'Next week'}’s schedule is not published yet</strong>
          <p class="muted small">You will get a notification when your manager publishes it.</p>
        </div>`;
        // A cover shift at another outlet can be published before your own outlet's week.
        if (shown.length) {
          html += `<h2 class="p11-h">Cover shifts already confirmed</h2>
            <div class="card p11-days">${shown.sort((a, b) => a.date.localeCompare(b.date)).map((a) => row(a.date, [a], null, today)).join('')}</div>`;
        }
        box.innerHTML = html;
        return;
      }

      if (home.editedAfterPublish) {
        html += `<p class="p11-note" role="status">Your manager is updating this week. Shifts below are live and may still change.</p>`;
      }

      let shiftCount = 0;
      let hours = 0;
      let restDays = 0;
      let leaveDays = 0;
      const rows = dates.map((date) => {
        const dayShifts = shown.filter((a) => a.date === date);
        const leave = dayShifts.length ? null : leaveOn(date);
        shiftCount += dayShifts.length;
        hours += dayShifts.reduce((sum, a) => sum + shiftHours(a.shiftType), 0);
        if (!dayShifts.length) { if (leave) leaveDays += 1; else restDays += 1; }
        return row(date, dayShifts, leave, today);
      }).join('');

      html += `
        <div class="p11-totals" aria-label="Week totals">
          <div><strong>${shiftCount}</strong><span>shift${shiftCount === 1 ? '' : 's'}</span></div>
          <div><strong>${hours}</strong><span>hours</span></div>
          <div><strong>${restDays}</strong><span>rest day${restDays === 1 ? '' : 's'}</span></div>
          ${leaveDays ? `<div><strong>${leaveDays}</strong><span>on leave</span></div>` : ''}
        </div>
        <div class="card p11-days">${rows}</div>
        <p class="muted small">Need a change? Go to Requests to swap a shift or apply for leave.</p>`;
      box.innerHTML = html;
    }

    function row(date, dayShifts, leave, today) {
      const isToday = date === today;
      const isPast = date < today;
      let body;
      if (dayShifts.length) {
        body = dayShifts.map((a) => {
          const s = SHIFTS[a.shiftType] || { label: a.shiftType, time: '' };
          const away = a.outletId && a.outletId !== profile.outletId;
          return `<div class="p11-shift ${esc(a.shiftType)}">
            <strong>${esc(s.label)}</strong>
            <span class="muted small">${esc(s.time)}</span>
            ${a.isCover ? `<span class="muted small">${chip('Cover', 'info')}${away ? ` at ${esc(outlets[a.outletId] || a.outletId)}` : ''}</span>` : ''}
          </div>`;
        }).join('');
      } else if (leave) {
        body = `<div class="p11-shift LEAVE"><strong>On leave</strong><span class="muted small">${esc(LEAVE_TYPES[leave.type] || leave.type)}</span></div>`;
      } else {
        body = `<div class="p11-shift OFF"><strong>Rest day</strong></div>`;
      }
      return `<div class="p11-day${isToday ? ' today' : ''}${isPast ? ' past' : ''}"${isToday ? ' aria-current="date"' : ''}>
        <div class="p11-date">${esc(shortDate(date))}${isToday ? '<span class="p11-today">Today</span>' : ''}</div>
        <div class="p11-body">${body}</div>
      </div>`;
    }

    draw();
    return () => stops.forEach((stop) => stop());
  },
};