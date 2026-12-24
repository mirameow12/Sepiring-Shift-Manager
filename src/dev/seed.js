// Development only (#/dev/seed, visible to the manager when running `npm run dev`).
// Loads the same sample outlet, staff, schedules and requests as the screen drafts,
// so everyone tests with the same data. Safe to run again: it overwrites the sample documents.
import { db } from '../firebase.js';
import { doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { COL } from '../services/collections.js';
import { mondayOf, addDays, toISO, weekLabel } from '../services/dates.js';
import { esc, toast, pageHeader } from '../services/ui.js';

const OUTLET = 'OUTLET-A';
const STAFF = [
  ['SEP-0100', 'Rosmah Ali', 'Restaurant Manager', 'manager', false, OUTLET],
  ['SEP-0101', 'Faizal Rahman', 'Assistant Restaurant Manager', 'staff', true, OUTLET],
  ['SEP-0102', 'Tan Mei Ling', 'Assistant Restaurant Manager', 'staff', true, OUTLET],
  ['SEP-0103', 'Kumar Selvam', 'Special Kitchen Hand', 'staff', true, OUTLET],
  ['SEP-0104', 'Aina Sofea', 'Kitchen Hand', 'staff', true, OUTLET],
  ['SEP-0105', 'Hakim Zulkifli', 'Kitchen Hand', 'staff', true, OUTLET],
  ['SEP-0106', 'Nurul Huda', 'Kitchen Hand', 'staff', true, OUTLET],
  ['SEP-0107', 'Daniel Wong', 'Kitchen Hand', 'staff', true, OUTLET],
  ['SEP-0109', 'Siti Mariam', 'Admin Assistant', 'staff', false, OUTLET],
  ['SEP-0201', 'Azlan Hamid', 'Kitchen Hand', 'staff', true, 'OUTLET-B'],
  ['SEP-0301', 'Priya Nair', 'Special Kitchen Hand', 'staff', true, 'OUTLET-C'],
];
// Monday..Sunday, O = Opening, C = Closing, - = rest day
const PATTERN = {
  'SEP-0101': 'OOCC-OC', 'SEP-0102': 'CCO-OCO', 'SEP-0103': 'O-OOCCO', 'SEP-0104': 'CO-COOC',
  'SEP-0105': 'OCCOC-O', 'SEP-0106': '-OCOCOC', 'SEP-0107': 'CCOCOC-',
};

function seedWeek(batch, monday, status) {
  const weekStart = toISO(monday);
  const scheduleId = `${OUTLET}_${weekStart}`;
  batch.set(doc(db, COL.schedules, scheduleId), {
    outletId: OUTLET, weekStart, status,
    publishedAt: status === 'Published' ? serverTimestamp() : null,
  });
  for (const [staffId, pattern] of Object.entries(PATTERN)) {
    [...pattern].forEach((code, i) => {
      const date = toISO(addDays(monday, i));
      const id = `${scheduleId}_${staffId}_${date}`;
      if (code === '-') return; // no document = rest day
      batch.set(doc(db, COL.assignments, id), { scheduleId, outletId: OUTLET, staffId, date, shiftType: code, isCover: false });
    });
  }
}

async function seed() {
  const batch = writeBatch(db);
  const thisMon = mondayOf(new Date());
  const nextMon = addDays(thisMon, 7);

  batch.set(doc(db, COL.outlets, OUTLET), { name: 'Sepiring Outlet A', location: '[outlet location]' });
  batch.set(doc(db, COL.outlets, 'OUTLET-B'), { name: 'Sepiring Outlet B', location: '[outlet location]' });
  batch.set(doc(db, COL.outlets, 'OUTLET-C'), { name: 'Sepiring Outlet C', location: '[outlet location]' });
  batch.set(doc(db, COL.shiftTypes, 'O'), { label: 'Opening', start: '09:00', end: '18:00', minStaff: 3 });
  batch.set(doc(db, COL.shiftTypes, 'C'), { label: 'Closing', start: '13:00', end: '22:00', minStaff: 3 });

  STAFF.forEach(([id, name, position, appRole, isRostered, outletId], i) => {
    batch.set(doc(db, COL.staff, id), {
      name, position, appRole, isRostered, outletId, status: 'Active',
      phone: `012-555 ${String(100 + i).padStart(4, '0')}`,
    });
  });

  seedWeek(batch, thisMon, 'Published');
  seedWeek(batch, nextMon, 'Draft');

  const tue = toISO(addDays(nextMon, 1));
  const thu = toISO(addDays(nextMon, 3));
  const sat = toISO(addDays(thisMon, 5));
  batch.set(doc(db, COL.swapRequests, 'sample-swap-1'), {
    requesterId: 'SEP-0104', colleagueId: 'SEP-0105', date: tue, requesterShift: 'O', colleagueShift: 'C',
    reason: 'Class at UiTM in the morning', colleagueStatus: 'Agreed', status: 'Pending',
    submittedAt: serverTimestamp(), decidedAt: null, decisionReason: '',
  });
  batch.set(doc(db, COL.swapRequests, 'sample-swap-2'), {
    requesterId: 'SEP-0107', colleagueId: 'SEP-0104', date: sat, requesterShift: 'C', colleagueShift: 'O',
    reason: 'Sister’s engagement in the evening', colleagueStatus: 'Waiting', status: 'Pending',
    submittedAt: serverTimestamp(), decidedAt: null, decisionReason: '',
  });
  batch.set(doc(db, COL.leaveRequests, 'sample-leave-1'), {
    staffId: 'SEP-0106', type: 'AL', startDate: thu, endDate: thu, reason: 'Family wedding in Ipoh',
    slipUrl: '', status: 'Pending', submittedAt: serverTimestamp(), decidedAt: null, decisionReason: '',
  });
  batch.set(doc(db, COL.coverRequests, 'sample-cover-1'), {
    outletId: OUTLET, date: toISO(new Date()), shiftType: 'O', reason: 'Kumar Selvam is on MC',
    status: 'Open', assignedTo: null, leaveId: null, createdAt: serverTimestamp(),
  });
  batch.set(doc(db, COL.notifications, 'sample-notif-1'), {
    to: STAFF.filter((s) => s[4] && s[5] === OUTLET).map((s) => s[0]),
    message: `Schedule for ${weekLabel(thisMon)} is published.`, link: '#/staff/schedule',
    sentAt: serverTimestamp(), readBy: [], deliveryStatus: 'Delivered',
  });
  batch.set(doc(db, COL.notifications, 'sample-notif-2'), {
    to: ['SEP-0104'], message: 'Daniel Wong asked you to swap shifts.', link: '#/staff/requests',
    sentAt: serverTimestamp(), readBy: [], deliveryStatus: 'Delivered',
  });

  await batch.commit();
}

export default {
  title: 'Load sample data',
  render(el) {
    el.innerHTML = `${pageHeader('Load sample data', 'Development only. Not in the built site.')}
      <section class="card stack">
        <p>Writes the sample outlet, ${STAFF.length} staff, this week (published) and next week (draft), and a few requests, matching the screen drafts.</p>
        <p class="muted small">Login accounts are separate: add them in Firebase console › Authentication (see README).
        Staff IDs: ${STAFF.map((s) => esc(s[0])).join(', ')}.</p>
        <div><button type="button" class="btn" id="seed">Load sample data</button></div>
      </section>`;
    el.querySelector('#seed').addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { await seed(); toast('Sample data loaded.'); }
      catch (err) { toast(`Failed: ${err.message}`); }
      e.target.disabled = false;
    });
  },
};
