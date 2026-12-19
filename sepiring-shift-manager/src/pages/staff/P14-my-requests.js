// P14 My requests (UC07, UC11). Owner: Nur Rihhadatul Aisy.
// Screen draft: P14 on the design canvas, "Screen drafts" page.
// Replace the TODO card below with the real page. Keep the default export shape:
//   title: shown in the browser tab (and the phone header)
//   render(el, ctx): draw into el. ctx.profile is the signed-in staff record.
//   Return a function from render() if you start onSnapshot listeners, so they stop when the user leaves.
import { pageHeader } from '../../services/ui.js';
import { requestTabs } from '../../layouts/staffLayout.js';
// Useful when you start:
// import { db } from '../../firebase.js';
// import { collection, query, where, getDocs, onSnapshot, addDoc, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
// import { COL, SHIFTS, STATUS } from '../../services/collections.js';
// import { sendNotification } from '../../services/notify.js';
// import { esc, chip, toast, loading, emptyState, errorState } from '../../services/ui.js';
// import { mondayOf, weekDates, shortDate, toISO } from '../../services/dates.js';

export default {
  title: 'My requests',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('My requests', 'Owner: Nur Rihhadatul Aisy · UC07, UC11')}
      ${requestTabs('/staff/requests')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>“Needs your reply”: swaps where colleagueId = me → I agree / Decline (UC07, owner of this part: Alya)</li>
        <li>My swap and leave requests, newest first, with status chips</li>
        <li>Tap a request to see who decided and the reason</li>
        </ul>
        <p class="muted small">Data: swapRequests, leaveRequests. Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
