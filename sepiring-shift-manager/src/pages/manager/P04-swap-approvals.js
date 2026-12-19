// P04 Swap approvals (UC08). Owner: Nur Alya Batrisyia.
// Screen draft: P04 on the design canvas, "Screen drafts" page.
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
  title: 'Swap approvals',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('Swap approvals', 'Owner: Nur Alya Batrisyia · UC08')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>Tabs: Pending / History</li>
        <li>Card per swap: both names, date, shift change, reason, colleague status</li>
        <li>Approve: swap the two assignments, status Approved, notify both</li>
        <li>Reject with a reason, notify both</li>
        <li>Approve disabled while colleagueStatus is waiting</li>
        </ul>
        <p class="muted small">Data: swapRequests, assignments. Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
