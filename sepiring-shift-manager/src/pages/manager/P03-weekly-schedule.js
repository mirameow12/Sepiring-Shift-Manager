// P03 Weekly schedule (UC02, UC03, UC04). Owner: Mira Sofea.
// Screen draft: P03 on the design canvas, "Screen drafts" page.
// Replace the TODO card below with the real page. Keep the default export shape:
//   title: shown in the browser tab (and the phone header)
//   render(el, ctx): draw into el. ctx.profile is the signed-in staff record.
//   Return a function from render() if you start onSnapshot listeners, so they stop when the user leaves.
import { pageHeader } from '../../services/ui.js';
// Useful when you start:
// import { db } from '../../firebase.js';
// import { collection, query, where, getDocs, onSnapshot, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
// import { COL, SHIFTS, STATUS } from '../../services/collections.js';
// import { sendNotification } from '../../services/notify.js';
// import { esc, chip, toast, loading, emptyState, errorState } from '../../services/ui.js';
// import { mondayOf, weekDates, shortDate, toISO } from '../../services/dates.js';

export default {
  title: 'Weekly schedule',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('Weekly schedule', 'Owner: Mira Sofea · UC02, UC03, UC04')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>Week picker (‹ week ›) using mondayOf() and weekLabel()</li>
        <li>Grid: rostered staff × 7 days; click a cell to cycle Opening → Closing → Off</li>
        <li>Copy last week</li>
        <li>Check conflicts: double booking, rostered on approved leave, fewer than minStaff per shift</li>
        <li>Publish: set status Published + sendToAllStaff()</li>
        <li>Approved leave days are locked</li>
        </ul>
        <p class="muted small">Data: schedules/{outletId}_{weekStart}, assignments (one document per staff per working day), staff (isRostered), leaveRequests (Approved), shiftTypes (minStaff). Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
