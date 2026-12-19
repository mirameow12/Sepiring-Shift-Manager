// P10 Home (UC05). Owner: Mira Sofea.
// Screen draft: P10 on the design canvas, "Screen drafts" page.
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
  title: 'Home',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('Home', 'Owner: Mira Sofea · UC05')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>Greeting with today’s date</li>
        <li>Today’s shift card and next shift</li>
        <li>Quick links to Swap (#/staff/swap) and Leave / MC (#/staff/leave)</li>
        <li>“Needs your reply” card when a colleague asked you to swap</li>
        <li>Latest 2 notifications</li>
        </ul>
        <p class="muted small">Data: assignments (this staff member), swapRequests (colleagueId = me, waiting), notifications. Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
