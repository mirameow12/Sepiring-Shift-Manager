
import { db } from '../../firebase.js';
import {
  collection,
  query,
  where,
  getDocs
} from 'firebase/firestore';

import {
  COL,
  SHIFTS,
  LEAVE_TYPES
} from '../../services/collections.js';

import {
  pageHeader,
  esc,
  chip,
  loading,
  errorState
} from '../../services/ui.js';

import './P08-reports.css';

const TYPES = {
  shifts: 'Shifts per staff',
  swaps: 'Swap history',
  leave: 'Leave records',
  cover: 'Covered shifts'
};

// Date helpers
const iso = d => [
  d.getFullYear(),
  String(d.getMonth() + 1).padStart(2, '0'),
  String(d.getDate()).padStart(2, '0')
].join('-');

const dateOf = s => new Date(s + 'T12:00:00');

const shiftDate = (s, n) => {
  const d = dateOf(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};

const monday = s =>
  shiftDate(s, -((dateOf(s).getDay() + 6) % 7));

const labelDate = s => s
  ? dateOf(s).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    })
  : '—';

const inRange = (d, from, to) =>
  typeof d === 'string' &&
  d >= from &&
  d <= to;

// Read Firestore collection
async function read(name, ...filters) {
  const ref = collection(db, COL[name]);

  const snap = await getDocs(
    filters.length ? query(ref, ...filters) : ref
  );

  return snap.docs.map(d => ({
    ...d.data(),
    id: d.id
  }));
}

// Generate report table
function table(headers, rows) {
  return `
    <div class="table-wrap">
      <table class="tbl p08-table">

        <thead>
          <tr>
            ${headers.map(h => `<th>${esc(h)}</th>`).join('')}
          </tr>
        </thead>

        <tbody>
          ${
            rows.length
              ? rows.map(r => `
                  <tr>
                    ${r.map(c => `<td>${c}</td>`).join('')}
                  </tr>
                `).join('')
              : `
                <tr>
                  <td colspan="${headers.length}" class="muted center">
                    No records found for this period.
                  </td>
                </tr>
              `
          }
        </tbody>

      </table>
    </div>
  `;
}

export default {
  title: 'Reports',

  render(el, { profile }) {

    if (profile?.appRole !== 'manager' || !profile.outletId) {
      el.innerHTML =
        pageHeader('Reports') +
        errorState('Manager outlet access is required.');
      return;
    }

    const outletId = profile.outletId;
    const start = monday(iso(new Date()));

    let disposed = false;
    let running = false;
    let staff = [];

    // Main page layout
    el.innerHTML = `
      <div class="p08">

        ${pageHeader(
          'Reports',
          'Shifts, swap history, leave records and covered shifts. Overtime stays in emplX.',
          '<button type="button" class="btn" data-export disabled>Export PDF</button>'
        )}

        <form class="card p08-filters" data-filters>

          <label class="lbl">
            Report
            <select class="inp" name="type">
              ${Object.entries(TYPES).map(([key, value]) => `
                <option value="${key}">
                  ${esc(value)}
                </option>
              `).join('')}
            </select>
          </label>

          <label class="lbl">
            From
            <input
              class="inp"
              name="from"
              type="date"
              value="${start}"
              required
            >
          </label>

          <label class="lbl">
            To
            <input
              class="inp"
              name="to"
              type="date"
              value="${shiftDate(start, 6)}"
              required
            >
          </label>

          <label class="lbl">
            Staff
            <select class="inp" name="person">
              <option value="">All staff</option>
            </select>
          </label>

          <div class="p08-submit">
            <button class="btn" type="submit" disabled>
              Show report
            </button>
          </div>

          <p
            class="form-error"
            data-error
            hidden
            role="alert"
          ></p>

        </form>

        <div class="p08-result" data-result>
          ${loading('Loading staff…')}
        </div>

      </div>
    `;

    const form = el.querySelector('[data-filters]');
    const result = el.querySelector('[data-result]');
    const error = el.querySelector('[data-error]');
    const submit = form.querySelector('button');
    const exporter = el.querySelector('[data-export]');

    const fields = Array.from(
      form.querySelectorAll('input, select')
    );

    const nameOf = id =>
      staff.find(s => s.id === id)?.name || id || '—';

    const shiftOf = code =>
      SHIFTS[code]?.label || code || '—';

    // Display validation error
    function showError(message) {
      error.textContent = message;
      error.hidden = false;
    }

    // Display report results
    function drawReport(type, from, to, person, data) {

      const {
        assignments,
        swaps,
        leave,
        cover,
        schedules
      } = data;

      const approvedLeave = leave.filter(
        l => l.status === 'Approved'
      );

      const covered = cover.filter(
        c => c.status === 'Covered'
      );

      const approvedSwaps = swaps.filter(
        s => s.status === 'Approved'
      );

      // Summary cards
      const summaries = [
        ['Shifts planned', assignments.length],
        ['Swaps approved', approvedSwaps.length],
        ['Leave and MC approved', approvedLeave.length],
        ['Shifts covered', covered.length]
      ];

      let reportTable;
      let note;

      // REPORT 1: SHIFTS PER STAFF
      if (type === 'shifts') {

        const published = new Set(
          schedules
            .filter(s => s.status === 'Published')
            .map(s => s.weekStart)
        );

        const days = [];

        for (
          let d = from;
          d <= to;
          d = shiftDate(d, 1)
        ) {
          days.push(d);
        }

        const people = staff.filter(s =>
          person
            ? s.id === person
            : (
                s.status === 'Active' &&
                s.isRostered === true
              ) ||
              assignments.some(a => a.staffId === s.id) ||
              approvedLeave.some(l => l.staffId === s.id)
        );

        const rows = people.map(s => {

          const own = assignments.filter(
            a => a.staffId === s.id
          );

          const ownLeave = approvedLeave.filter(
            l => l.staffId === s.id
          );

          const opening = own.filter(
            a => a.shiftType === 'O'
          ).length;

          const closing = own.filter(
            a => a.shiftType === 'C'
          ).length;

          const worked = new Set(
            own.map(a => a.date)
          );

          const leaveDays = days.filter(d =>
            ownLeave.some(l =>
              inRange(d, l.startDate, l.endDate)
            )
          );

          const eligible =
            s.status === 'Active' &&
            s.isRostered === true;

          const knownDays = days.filter(d =>
            published.has(monday(d))
          );

          const rest = eligible && knownDays.length
            ? knownDays.filter(d =>
                !worked.has(d) &&
                !leaveDays.includes(d)
              ).length
            : '—';

          const hours = (opening + closing) * 8;

          return [
            esc(s.name || s.id),
            esc(s.position),
            opening,
            closing,
            rest,
            leaveDays.length,
            `${hours} h`
          ];
        });

        reportTable = table(
          [
            'Staff',
            'Role',
            'Opening',
            'Closing',
            'Rest days',
            'Leave days',
            'Hours'
          ],
          rows
        );

        note =
          'Hours = Opening and Closing assignments × 8 working hours ' +
          '(planned, not actual attendance). Rest days are counted only ' +
          'in published weeks for currently active, rostered staff; a dash ' +
          'means not inferred. Leave days are approved calendar days within ' +
          'the selected range. Draft and published assignments are included.';

      // REPORT 2: SWAP HISTORY
      } else if (type === 'swaps') {

        const rows = swaps
          .sort((a, b) => a.date.localeCompare(b.date))
          .map(s => [
            esc(labelDate(s.date)),
            esc(nameOf(s.requesterId)),
            esc(nameOf(s.colleagueId)),
            esc(shiftOf(s.requesterShift)),
            esc(shiftOf(s.colleagueShift)),
            chip(s.status || 'Unknown'),
            esc(s.reason || '—')
          ]);

        reportTable = table(
          [
            'Date',
            'Requester',
            'Colleague',
            'Requester shift',
            'Colleague shift',
            'Status',
            'Reason'
          ],
          rows
        );

        note =
          'Includes all swap statuses; date refers to the requested ' +
          'shift, not the submission date.';

      // REPORT 3: LEAVE RECORDS
      } else if (type === 'leave') {

        const rows = leave
          .sort((a, b) =>
            a.startDate.localeCompare(b.startDate)
          )
          .map(l => [
            esc(nameOf(l.staffId)),
            esc(LEAVE_TYPES[l.type] || l.type),
            esc(labelDate(l.startDate)),
            esc(labelDate(l.endDate)),
            chip(l.status || 'Unknown'),
            esc(l.reason || '—')
          ]);

        reportTable = table(
          [
            'Staff',
            'Type',
            'From',
            'To',
            'Status',
            'Reason'
          ],
          rows
        );

        note =
          'Includes leave records overlapping the selected period, ' +
          'regardless of status. MC images are not included in the report.';

      // REPORT 4: COVERED SHIFTS
      } else {

        const rows = covered
          .sort((a, b) => a.date.localeCompare(b.date))
          .map(c => [
            esc(labelDate(c.date)),
            esc(shiftOf(c.shiftType)),
            esc(c.reason || '—'),
            esc(nameOf(c.assignedTo)),
            chip(c.status)
          ]);

        reportTable = table(
          [
            'Date',
            'Shift',
            'Reason',
            'Assigned to',
            'Status'
          ],
          rows
        );

        note =
          'Only cover requests with Covered status are shown.';
      }

      // Render summary cards and selected report
      result.innerHTML = `

        <div class="p08-print-heading">
          <h1>Sepiring Shift Manager – Reports</h1>

          <p>
            ${esc(outletId)} ·
            ${esc(TYPES[type])} ·
            ${esc(labelDate(from))} –
            ${esc(labelDate(to))}
          </p>
        </div>

        <div class="p08-summary">

          ${summaries.map(([label, value]) => `
            <section class="card p08-stat">
              <p class="muted">${esc(label)}</p>
              <strong>${value}</strong>
            </section>
          `).join('')}

        </div>

        <section class="card p08-report">

          <div class="p08-report-head">

            <h2>
              ${esc(TYPES[type])} ·
              ${esc(labelDate(from))} –
              ${esc(labelDate(to))}
            </h2>

            <span class="muted small">
              ${esc(person ? nameOf(person) : 'All staff')}
            </span>

          </div>

          ${reportTable}

          <p class="p08-note muted small">
            ${esc(note)}
          </p>

          <p class="p08-note muted small">
            Outlet: ${esc(outletId)}.
            Swap and leave records are attributed using
            current staff outlet membership.
          </p>

        </section>
      `;
    }

    // Retrieve and filter report data
    async function showReport() {

      if (disposed || running) return;

      const type = form.elements.type.value;
      const from = form.elements.from.value;
      const to = form.elements.to.value;
      const person = form.elements.person.value;

      error.hidden = true;
      exporter.disabled = true;

      // Date range validation
      if (!from || !to || from > to) {
        showError('Select a valid date range.');
        return;
      }

      if (to > shiftDate(from, 365)) {
        showError(
          'Choose a date range of up to 366 calendar days.'
        );
        return;
      }

      running = true;
      submit.disabled = true;

      fields.forEach(f => f.disabled = true);

      result.innerHTML = loading('Generating report…');

      try {

        const [a, s, l, c, w] = await Promise.all([

          read(
            'assignments',
            where('outletId', '==', outletId)
          ),

          read(
            'swapRequests',
            where('date', '>=', from),
            where('date', '<=', to)
          ),

          read(
            'leaveRequests',
            where('startDate', '<=', to)
          ),

          read(
            'coverRequests',
            where('outletId', '==', outletId)
          ),

          read(
            'schedules',
            where('outletId', '==', outletId)
          )

        ]);

        if (disposed) return;

        const ids = new Set(
          staff.map(x => x.id)
        );

        const assignments = a.filter(x =>
          inRange(x.date, from, to) &&
          (!person || x.staffId === person)
        );

        const swaps = s.filter(x =>
          ids.has(x.requesterId) &&
          (
            !person ||
            x.requesterId === person ||
            x.colleagueId === person
          )
        );

        const leave = l.filter(x =>
          ids.has(x.staffId) &&
          x.startDate <= to &&
          x.endDate >= from &&
          (!person || x.staffId === person)
        );

        const cover = c.filter(x =>
          inRange(x.date, from, to) &&
          (!person || x.assignedTo === person)
        );

        drawReport(
          type,
          from,
          to,
          person,
          {
            assignments,
            swaps,
            leave,
            cover,
            schedules: w
          }
        );

        exporter.disabled = false;

      } catch (err) {

        if (!disposed) {
          result.innerHTML = errorState(err);
        }

      } finally {

        running = false;

        if (!disposed) {
          submit.disabled = false;
          fields.forEach(f => f.disabled = false);
        }
      }
    }

    // Show report button
    form.onsubmit = event => {
      event.preventDefault();
      showReport();
    };

    form.onchange = () => {
      exporter.disabled = true;
    };

    // Export PDF
    exporter.onclick = () => {
      if (!exporter.disabled) {
        window.print();
      }
    };

    // Load staff filter
    read(
      'staff',
      where('outletId', '==', outletId)
    ).then(records => {

      if (disposed) return;

      staff = records.sort((a, b) =>
        String(a.name || a.id)
          .localeCompare(String(b.name || b.id))
      );

      form.elements.person.innerHTML =
        '<option value="">All staff</option>' +

        staff.map(s => `
          <option value="${esc(s.id)}">
            ${esc(s.name || s.id)} (${esc(s.id)})
          </option>
        `).join('');

      submit.disabled = false;

      showReport();

    }).catch(err => {

      if (!disposed) {
        result.innerHTML = errorState(err);
      }

    });

    // Ignore pending asynchronous results after leaving P08
    return () => {
      disposed = true;
    };

  }
};
