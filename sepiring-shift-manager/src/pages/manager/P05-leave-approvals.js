// P05 Leave and MC (UC10). Owner: Nur Rihhadatul Aisy.
// Screen draft: P05 on the design canvas, "Screen drafts" page.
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
  title: 'Leave and MC',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('Leave and MC', 'Owner: Nur Rihhadatul Aisy · UC10')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>Filter: All / AL / EL / MC; tabs Pending / History</li>
        <li>Show MC slip photo (slipUrl)</li>
        <li>Show affected shifts</li>
        <li>Approve: status Approved, remove the affected assignments, create a coverRequest for each, notify staff</li>
        <li>Reject with a reason, notify staff</li>
        <li>“Find cover” button to #/manager/cover</li>
        </ul>
        <p class="muted small">Data: leaveRequests, assignments, coverRequests. Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
