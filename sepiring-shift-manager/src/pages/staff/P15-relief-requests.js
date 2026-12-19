// P15 Relief requests (UC14). Owner: Nur Izyani Najihah.
// Screen draft: P15 on the design canvas, "Screen drafts" page.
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
  title: 'Relief requests',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('Relief requests', 'Owner: Nur Izyani Najihah · UC14')}
      ${requestTabs('/staff/relief')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>Requests where reliefStaffId = me</li>
        <li>Show outlet, date, shift time, manager contact</li>
        <li>Accept or Decline (with optional note); notify the manager</li>
        <li>Earlier requests with status</li>
        </ul>
        <p class="muted small">Data: reliefRequests, coverRequests. Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
