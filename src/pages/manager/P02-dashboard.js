import './P02-dashboard.css';
import { db } from '../../firebase.js';
import { collection, query, where, getDocs, getDoc, doc } from 'firebase/firestore';
import { COL, SHIFTS, STATUS, LEAVE_TYPES } from '../../services/collections.js';
import { checkConflicts, leaveDaysInWeek } from '../../services/conflicts.js';
import { esc, chip, loading, errorState } from '../../services/ui.js';
import { mondayOf, addDays, toISO, weekDates, shortDate } from '../../services/dates.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function greeting(name) {
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return `${part}, ${(name || '').split(' ')[0]}`;
}

function longDate(d) {
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

function roleTag(position = '') {
  const map = {
    'Restaurant Manager': 'RM',
    'Assistant Restaurant Manager': 'ARM',
    'Special Kitchen Hand': 'SK/H',
    'Kitchen Hand': 'K/H',
    'Admin Assistant': 'Admin',
  };
  return map[position] || position;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

export default {
  title: 'Dashboard',
  render(el, { profile }) {
    const outletId = profile.outletId;
    const today = new Date();
    const todayISO = toISO(today);

    el.innerHTML = `
      <header class="page-header">
        <div><h1>${esc(greeting(profile.name))}</h1><p class="muted">${esc(longDate(today))}</p></div>
        <div class="actions"><a class="btn" href="#/manager/schedule">Open next week’s schedule</a></div>
      </header>
      <div id="p02">${loading()}</div>`;
    const box = el.querySelector('#p02');

    async function load() {
      const nextMon = mondayOf(addDays(today, 7));
      const nextDates = weekDates(nextMon).map(toISO);
      const nextId = `${outletId}_${toISO(nextMon)}`;

      const [staffSnap, swapSnap, leaveSnap, coverSnap, schedSnap, nextSnap, todaySnap, typeSnap] = await Promise.all([
        getDocs(collection(db, COL.staff)),
        getDocs(query(collection(db, COL.swapRequests), where('status', '==', STATUS.pending))),
        getDocs(collection(db, COL.leaveRequests)),
        getDocs(query(collection(db, COL.coverRequests), where('outletId', '==', outletId))),
        getDoc(doc(db, COL.schedules, nextId)),
        getDocs(query(collection(db, COL.assignments), where('scheduleId', '==', nextId))),
        getDocs(query(collection(db, COL.assignments), where('date', '==', todayISO))),
        getDocs(collection(db, COL.shiftTypes)),
      ]);

      const staff = staffSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const byId = Object.fromEntries(staff.map((p) => [p.id, p]));
      const here = new Set(staff.filter((p) => p.outletId === outletId).map((p) => p.id));
      const nameOf = (id) => byId[id]?.name || id;

      const swaps = swapSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .filter((s) => here.has(s.requesterId) || here.has(s.colleagueId));
      const leaves = leaveSnap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((l) => here.has(l.staffId));
      const pendingLeave = leaves.filter((l) => l.status === STATUS.pending);
      const approvedLeave = leaves.filter((l) => l.status === STATUS.approved);
      const openCovers = coverSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .filter((c) => c.status === STATUS.open)
        .sort((a, b) => a.date.localeCompare(b.date) || a.shiftType.localeCompare(b.shiftType));

      const schedule = schedSnap.exists() ? schedSnap.data() : null;
      const nextAssignments = nextSnap.docs.map((d) => d.data());
      const minStaff = { O: 3, C: 3 };
      typeSnap.docs.forEach((d) => { minStaff[d.id] = d.data().minStaff ?? minStaff[d.id]; });
      const conflicts = nextAssignments.length
        ? checkConflicts({
          dates: nextDates,
          assignments: nextAssignments,
          leaveDays: leaveDaysInWeek(approvedLeave, nextDates),
          staffNames: Object.fromEntries(staff.map((p) => [p.id, p.name])),
          minStaff,
        })
        : [];

      const todayShifts = todaySnap.docs.map((d) => d.data()).filter((a) => a.outletId === outletId);
      const onLeaveToday = approvedLeave.filter((l) => todayISO >= l.startDate && todayISO <= l.endDate);

      return {
        nextMon, nextDates, swaps, pendingLeave, approvedLeave, openCovers, schedule, nextAssignments,
        conflicts, todayShifts, onLeaveToday, nameOf, byId,
      };
    }

    function card(label, value, sub, cls = '') {
      return `<div class="card p02-stat">
        <span class="muted small">${esc(label)}</span>
        <strong class="p02-num ${cls}">${esc(value)}</strong>
        <span class="muted small">${esc(sub)}</span>
      </div>`;
    }

    function coverSource(d) {
      const types = new Set(d.openCovers.map((c) => {
        const l = d.approvedLeave.find((x) => x.id === c.leaveId);
        if (l) return l.type;
        return ['MC', 'AL', 'EL'].find((t) => (c.reason || '').includes(t)) || 'leave';
      }));
      const list = [...types];
      return `From approved ${list.length === 1 ? list[0] : list.join(' / ')}`;
    }

    function cards(d) {
      const pending = d.swaps.length + d.pendingLeave.length;
      const pendingSub = pending ? `${plural(d.swaps.length, 'swap')}, ${d.pendingLeave.length} leave` : 'Nothing to approve';
      const range = `${shortDate(d.nextDates[0])} – ${shortDate(d.nextDates[6])}`;
      const conflictSub = d.nextAssignments.length ? `In the ${range} ${d.schedule?.status === 'Published' ? 'schedule' : 'draft'}` : 'Next week has no shifts yet';
      const status = d.schedule?.status || 'Not started';
      const statusSub = status === 'Published' ? 'Staff notified' : status === 'Draft' ? 'Publish by Sunday' : 'Start planning next week';
      return `<section class="p02-cards">
        ${card('Pending requests', pending, pendingSub)}
        ${card('Schedule conflicts', d.conflicts.length, conflictSub, d.conflicts.length ? 'err' : '')}
        ${card('Shifts needing cover', d.openCovers.length, d.openCovers.length ? coverSource(d) : 'All shifts covered', d.openCovers.length ? 'warn' : '')}
        ${card('Next week’s schedule', status, statusSub, status === 'Published' ? 'ok' : '')}
      </section>`;
    }

    function alertRow(tag, kind, text, label, href) {
      return `<div class="p02-alert">
        ${chip(tag, kind)}
        <span class="p02-text">${esc(text)}</span>
        <a class="btn2" href="${esc(href)}">${esc(label)}</a>
      </div>`;
    }

    function alerts(d) {
      const rows = [];
      d.openCovers.forEach((c) => {
        const day = c.date === todayISO ? 'Today' : shortDate(c.date);
        rows.push(alertRow('Needs cover', 'warn', `${day}, ${SHIFTS[c.shiftType]?.label || c.shiftType}: ${c.reason || 'Shift needs cover'}.`, 'Find cover', `#/manager/cover?id=${c.id}`));
      });
      if (!d.schedule) {
        rows.push(alertRow('Not started', 'mute', `Next week’s schedule (${shortDate(d.nextDates[0])} – ${shortDate(d.nextDates[6])}) has not been created yet.`, 'Open schedule', '#/manager/schedule'));
      }
      d.conflicts.filter((p) => p.kind === 'Leave clash').forEach((p) => rows.push(alertRow(p.kind, 'err', p.text, 'Open schedule', '#/manager/schedule')));
      d.conflicts.filter((p) => p.kind === 'Short-staffed').forEach((p) => rows.push(alertRow(p.kind, 'warn', p.text, 'Open schedule', '#/manager/schedule')));
      d.swaps.filter((s) => s.colleagueStatus === 'Agreed').forEach((s) => {
        rows.push(alertRow('Swap request', 'info', `${d.nameOf(s.requesterId)} and ${d.nameOf(s.colleagueId)} want to swap on ${shortDate(s.date)}.`, 'Review', '#/manager/swaps'));
      });
      d.pendingLeave.forEach((l) => {
        const when = l.startDate === l.endDate ? shortDate(l.startDate) : `${shortDate(l.startDate)} – ${shortDate(l.endDate)}`;
        rows.push(alertRow('Leave request', 'info', `${d.nameOf(l.staffId)} applied for ${LEAVE_TYPES[l.type] || l.type} on ${when}.`, 'Review', '#/manager/leave'));
      });

      const max = 8;
      const extra = rows.length - max;
      return `<section class="card p02-panel">
        <h2>Alerts</h2>
        ${rows.length ? rows.slice(0, max).join('') : '<p class="muted p02-none">No alerts. Everything is on track.</p>'}
        ${extra > 0 ? `<p class="muted small p02-more">and ${extra} more. Open the related page to see them all.</p>` : ''}
      </section>`;
    }

    function shiftRow(tagHtml, name, rightHtml) {
      return `<div class="p02-shift">${tagHtml}<span class="p02-text">${esc(name)}</span>${rightHtml}</div>`;
    }

    function onShift(d) {
      const tagFor = (code) => chip(SHIFTS[code]?.label || code, code === 'O' ? 'info' : 'mute');
      const list = [];
      d.todayShifts.forEach((a) => {
        const p = d.byId[a.staffId];
        list.push({ code: a.shiftType, last: 0, html: shiftRow(tagFor(a.shiftType), p?.name || a.staffId, a.isCover ? chip('Cover', 'ok') : chip(roleTag(p?.position), 'mute')) });
      });
      d.openCovers.filter((c) => c.date === todayISO).forEach((c) => {
        list.push({ code: c.shiftType, last: 1, html: shiftRow(tagFor(c.shiftType), 'Uncovered', `<a class="chip warn p02-link" href="#/manager/cover?id=${esc(c.id)}">Needs cover</a>`) });
      });
      list.sort((a, b) => (a.code === b.code ? a.last - b.last : a.code === 'O' ? -1 : 1));
      const rows = list.map((r) => r.html);
      d.onLeaveToday.forEach((l) => {
        rows.push(shiftRow(chip('Leave', 'err'), d.nameOf(l.staffId), chip(`On ${l.type}`, 'err')));
      });
      return `<section class="card p02-panel">
        <div class="p02-panel-top"><h2>On shift today</h2>${chip(shortDate(today), 'info')}</div>
        ${rows.length ? rows.join('') : '<p class="muted p02-none">No shifts today.</p>'}
      </section>`;
    }

    load()
      .then((d) => {
        box.innerHTML = `${cards(d)}<div class="p02-grid">${alerts(d)}${onShift(d)}</div>`;
      })
      .catch((err) => { box.innerHTML = errorState(err); });
  },
};
