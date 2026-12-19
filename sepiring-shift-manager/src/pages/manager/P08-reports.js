// P08 Reports (UC17). Owner: Nur Syarafeena.
// Screen draft: P08 on the design canvas, "Screen drafts" page.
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
  title: 'Reports',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('Reports', 'Owner: Nur Syarafeena · UC17')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>Report type: shifts per staff, swap history, leave records, covered shifts</li>
        <li>Date range and staff filters</li>
        <li>Summary cards and a table</li>
        <li>Export PDF (window.print() with a print stylesheet is enough)</li>
        </ul>
        <p class="muted small">Data: assignments, swapRequests, leaveRequests, coverRequests. Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
