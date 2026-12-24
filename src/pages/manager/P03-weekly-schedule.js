// P03 Weekly schedule (UC02 Create draft, UC03 Check conflicts, UC04 Publish).
// Screen draft: P03 on the design canvas, "Screen drafts" page.
import './P03-weekly-schedule.css';
import { db } from '../../firebase.js';
import {
  collection, query, where, getDocs, getDoc, doc, setDoc, deleteDoc, writeBatch, serverTimestamp,
} from 'firebase/firestore';
import { COL, SHIFTS } from '../../services/collections.js';
import { sendToAllStaff } from '../../services/notify.js';
import { checkConflicts, countShifts, leaveDaysInWeek } from '../../services/conflicts.js';
import { esc, chip, toast, loading, errorState } from '../../services/ui.js';
import { mondayOf, addDays, toISO, fromISO, weekDates, weekLabel } from '../../services/dates.js';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const NEXT = { OFF: 'O', O: 'C', C: 'OFF' }; // click order: Off -> Opening -> Closing -> Off
const LEAVE_LABEL = { AL: 'AL', EL: 'EL', MC: 'MC' };

export default {
  title: 'Weekly schedule',
  render(el, { profile }) {
    const outletId = profile.outletId;
    let monday = mondayOf(addDays(new Date(), 7)); // opens on next week, the one being planned
    let panel = null; // null | 'publish' | 'copy'
    let busy = false;
    let s = null; // everything loaded for the shown week

    el.innerHTML = `<div class="stack" id="p03">${loading()}</div>`;
    const root = el.querySelector('#p03');

    const scheduleIdFor = (m) => `${outletId}_${toISO(m)}`;
    const assignmentId = (scheduleId, staffId, date) => `${scheduleId}_${staffId}_${date}`;

    async function load() {
      const scheduleId = scheduleIdFor(monday);
      const dates = weekDates(monday).map(toISO);
      const [schedSnap, staffSnap, assignSnap, leaveSnap, typeSnap] = await Promise.all([
        getDoc(doc(db, COL.schedules, scheduleId)),
        getDocs(query(collection(db, COL.staff), where('outletId', '==', outletId))),
        getDocs(query(collection(db, COL.assignments), where('scheduleId', '==', scheduleId))),
        getDocs(query(collection(db, COL.leaveRequests), where('status', '==', 'Approved'))),
        getDocs(collection(db, COL.shiftTypes)),
      ]);
      const allStaff = staffSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const roster = allStaff
        .filter((p) => p.isRostered && p.status !== 'Deactivated' && p.appRole !== 'manager')
        .sort((a, b) => a.id.localeCompare(b.id));
      const minStaff = { O: 3, C: 3 };
      typeSnap.docs.forEach((d) => { minStaff[d.id] = d.data().minStaff ?? minStaff[d.id]; });
      const assignments = assignSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      s = {
        scheduleId,
        dates,
        schedule: schedSnap.exists() ? schedSnap.data() : null,
        roster,
        staffNames: Object.fromEntries(allStaff.map((p) => [p.id, p.name])),
        assignments,
        leaveDays: leaveDaysInWeek(leaveSnap.docs.map((d) => d.data()), dates),
        minStaff,
      };
    }

    function cellFor(staffId, date) {
      const a = s.assignments.find((x) => x.staffId === staffId && x.date === date);
      const leave = s.leaveDays[`${staffId}_${date}`];
      if (a && leave) return { cls: 'CLASH', top: SHIFTS[a.shiftType].label, sub: `On ${leave}!`, a };
      if (leave) return { cls: 'LEAVE', top: LEAVE_LABEL[leave] || leave, sub: 'Approved leave' };
      if (a) return { cls: a.shiftType, top: SHIFTS[a.shiftType].label, sub: SHIFTS[a.shiftType].time.replace(' – ', '–'), a };
      return { cls: 'OFF', top: 'Off', sub: 'Rest day' };
    }

    function statusChip() {
      if (!s.schedule) return chip('Not started', 'mute');
      if (s.schedule.status === 'Published' && s.schedule.editedAfterPublish) return chip('Edited since publishing', 'info');
      if (s.schedule.status === 'Published') return chip('Published · staff notified', 'ok');
      return chip('Draft · not visible to staff', 'warn');
    }

    function publishLabel() {
      if (s.schedule?.status === 'Published') return s.schedule.editedAfterPublish ? 'Publish changes' : 'Published';
      return 'Check and publish';
    }

    function draw() {
      const problems = checkConflicts(s);
      const counts = countShifts(s.assignments.filter((a) => !s.leaveDays[`${a.staffId}_${a.date}`]), s.dates);
      const shortDays = new Set(problems.filter((p) => p.kind === 'Short-staffed').map((p) => p.date));
      const rosterIds = new Set(s.roster.map((p) => p.id));
      const coverRows = s.assignments.filter((a) => !rosterIds.has(a.staffId));
      const published = s.schedule?.status === 'Published' && !s.schedule.editedAfterPublish;

      const header = `<header class="page-header">
        <div class="stack" style="gap:6px">
          <div class="p03-title"><h1>Weekly schedule</h1>${statusChip()}</div>
          <div class="p03-week">
            <button type="button" class="btn2" data-act="prev" aria-label="Previous week">‹</button>
            <strong>${esc(weekLabel(monday))}</strong>
            <button type="button" class="btn2" data-act="next" aria-label="Next week">›</button>
            <button type="button" class="btn2" data-act="this">This week</button>
          </div>
        </div>
        <div class="actions">
          <button type="button" class="btn2" data-act="copy">Copy last week</button>
          <button type="button" class="btn" data-act="publish" ${published ? 'disabled' : ''}>${publishLabel()}</button>
        </div>
      </header>`;

      let panelHtml = '';
      if (panel === 'publish') {
        const n = s.roster.length;
        panelHtml = `<section class="card p03-panel${problems.length ? '' : ' ok'}">
          <h2>${problems.length ? `${problems.length} issue(s) found. Fix them first or publish anyway.` : `No conflicts. Every shift has enough staff.`}</h2>
          <div class="row">
            <button type="button" class="btn ok" data-act="confirm-publish">Publish and notify ${n} staff</button>
            <button type="button" class="btn2" data-act="close">Keep editing</button>
          </div></section>`;
      } else if (panel === 'copy') {
        panelHtml = `<section class="card p03-panel">
          <h2>Replace this week’s shifts with last week’s?</h2>
          <p class="muted small" style="margin:0">Days on approved leave stay off. Cover shifts are not copied.</p>
          <div class="row">
            <button type="button" class="btn" data-act="confirm-copy">Copy last week</button>
            <button type="button" class="btn2" data-act="close">Cancel</button>
          </div></section>`;
      }

      const problemsHtml = problems.length ? `<section class="card p03-panel">
          <h2>${problems.length} conflict${problems.length > 1 ? 's' : ''} found</h2>
          ${problems.map((p) => `<div class="p03-problem">${chip(p.kind, p.cls)}<span>${esc(p.text)}</span></div>`).join('')}
        </section>` : '';

      const dayHeads = s.dates.map((date, i) => {
        const c = counts[date];
        const short = shortDays.has(date);
        const d = fromISO(date);
        return `<div class="p03-day${short ? ' short' : ''}"><b>${DAY_NAMES[i]}</b><span>${d.getDate()} ${MONTHS[d.getMonth()]}</span>
          <small>O ${c.O}/${s.minStaff.O} · C ${c.C}/${s.minStaff.C}</small></div>`;
      }).join('');

      const rows = s.roster.map((p) => {
        let shifts = 0;
        const cells = s.dates.map((date) => {
          const c = cellFor(p.id, date);
          if (c.a && c.cls !== 'CLASH') shifts++;
          return `<button type="button" class="cell ${c.cls}" data-staff="${esc(p.id)}" data-date="${date}"
            aria-label="${esc(p.name)}, ${date}: ${esc(c.top)}"><b>${esc(c.top)}</b><span>${esc(c.sub)}</span></button>`;
        }).join('');
        return `<div class="p03-name"><strong>${esc(p.name)}</strong><span>${esc(p.position || '')}</span></div>${cells}<span class="p03-hours">${shifts * 8} h</span>`;
      }).join('');

      const coverHtml = coverRows.length ? `<div class="p03-name"><strong>Cover and relief</strong><span>Assigned from Emergency cover</span></div>` +
        s.dates.map((date) => {
          const here = coverRows.filter((a) => a.date === date);
          if (!here.length) return '<div class="cell OFF" aria-hidden="true"><b>–</b></div>';
          return `<div class="cell COVER"><b>${esc((s.staffNames[here[0].staffId] || here[0].staffId).split(' ')[0])}</b><span>${esc(SHIFTS[here[0].shiftType].label)}</span></div>`;
        }).join('') + '<span></span>' : '';

      root.innerHTML = `${header}${panelHtml}${problemsHtml}
        <section class="card p03-gridwrap">
          ${s.roster.length ? `<div class="p03-grid">
            <span class="head">Staff</span>${dayHeads}<span class="head" style="text-align:right">Hours</span>
            ${rows}${coverHtml}
          </div>` : '<p class="muted">No rostered staff yet. Add staff in the Staff list first.</p>'}
        </section>
        <div class="p03-legend">
          <span><i style="background:var(--info-bg)"></i>Opening ${esc(SHIFTS.O.time)}</span>
          <span><i style="background:var(--navy)"></i>Closing ${esc(SHIFTS.C.time)}</span>
          <span><i style="background:var(--warn-bg)"></i>Approved leave (locked)</span>
          <span><i style="background:var(--err-bg);border:1px solid #D93A32"></i>Conflict: click to take the shift off</span>
          <span>Click a cell: Off → Opening → Closing → Off</span>
        </div>`;
    }

    // Make sure the schedule document exists before the first shift is saved (UC02).
    // Editing a published week marks it "Edited since publishing" until it is published again.
    async function touchSchedule() {
      const ref = doc(db, COL.schedules, s.scheduleId);
      if (!s.schedule) {
        s.schedule = { outletId, weekStart: s.dates[0], status: 'Draft', publishedAt: null, editedAfterPublish: false };
        await setDoc(ref, s.schedule);
      } else if (s.schedule.status === 'Published' && !s.schedule.editedAfterPublish) {
        s.schedule.editedAfterPublish = true;
        await setDoc(ref, { editedAfterPublish: true }, { merge: true });
      }
    }

    async function clickCell(btn) {
      const { staff: staffId, date } = btn.dataset;
      const c = cellFor(staffId, date);
      if (c.cls === 'LEAVE') { toast(`${s.staffNames[staffId]} is on approved leave on this day. The shift is locked.`); return; }
      btn.disabled = true;
      await touchSchedule();
      const id = assignmentId(s.scheduleId, staffId, date);
      // A clash (rostered on approved leave) is fixed by taking the shift off.
      const next = c.cls === 'CLASH' ? 'OFF' : NEXT[c.a ? c.a.shiftType : 'OFF'];
      if (next === 'OFF') {
        await deleteDoc(doc(db, COL.assignments, id));
        s.assignments = s.assignments.filter((a) => a.id !== id);
      } else {
        const data = { scheduleId: s.scheduleId, outletId, staffId, date, shiftType: next, isCover: false };
        await setDoc(doc(db, COL.assignments, id), data);
        s.assignments = s.assignments.filter((a) => a.id !== id).concat([{ id, ...data }]);
      }
      draw();
    }

    async function copyLastWeek() {
      const prevId = scheduleIdFor(addDays(monday, -7));
      const prev = await getDocs(query(collection(db, COL.assignments), where('scheduleId', '==', prevId)));
      if (prev.empty) { panel = null; draw(); toast('Last week has no schedule to copy.'); return; }
      await touchSchedule();
      const rosterIds = new Set(s.roster.map((p) => p.id));
      const batch = writeBatch(db);
      s.assignments.filter((a) => !a.isCover).forEach((a) => batch.delete(doc(db, COL.assignments, a.id)));
      let copied = 0;
      prev.docs.forEach((d) => {
        const a = d.data();
        if (a.isCover || !rosterIds.has(a.staffId)) return;
        const date = toISO(addDays(fromISO(a.date), 7));
        if (s.leaveDays[`${a.staffId}_${date}`]) return; // leave stays off
        const id = assignmentId(s.scheduleId, a.staffId, date);
        batch.set(doc(db, COL.assignments, id), { scheduleId: s.scheduleId, outletId, staffId: a.staffId, date, shiftType: a.shiftType, isCover: false });
        copied++;
      });
      await batch.commit();
      panel = null;
      await load();
      draw();
      toast(`Copied ${copied} shifts from last week.`);
    }

    async function publish() {
      const wasEdited = s.schedule?.status === 'Published';
      await setDoc(doc(db, COL.schedules, s.scheduleId), {
        outletId, weekStart: s.dates[0], status: 'Published', publishedAt: serverTimestamp(), editedAfterPublish: false,
      }, { merge: true });
      await sendToAllStaff(s.roster,
        wasEdited ? `Schedule for ${weekLabel(monday)} was updated. Check your shifts.` : `Schedule for ${weekLabel(monday)} is published.`,
        '#/staff/schedule');
      panel = null;
      await load();
      draw();
      toast(wasEdited ? 'Changes published. Staff have been notified.' : `Schedule published. ${s.roster.length} staff notified.`);
    }

    async function run(task) {
      if (busy) return;
      busy = true;
      try { await task(); } catch (err) { root.insertAdjacentHTML('afterbegin', errorState(err)); }
      busy = false;
    }

    root.addEventListener('click', (e) => {
      const cell = e.target.closest('button.cell');
      if (cell) return run(() => clickCell(cell));
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'prev' || act === 'next' || act === 'this') {
        monday = act === 'this' ? mondayOf(new Date()) : addDays(monday, act === 'prev' ? -7 : 7);
        panel = null;
        root.innerHTML = loading();
        return run(async () => { await load(); draw(); });
      }
      if (act === 'publish') { panel = 'publish'; return draw(); }
      if (act === 'copy') { panel = 'copy'; return draw(); }
      if (act === 'close') { panel = null; return draw(); }
      if (act === 'confirm-publish') return run(publish);
      if (act === 'confirm-copy') return run(copyLastWeek);
    });

    run(async () => { await load(); draw(); });
  },
};
