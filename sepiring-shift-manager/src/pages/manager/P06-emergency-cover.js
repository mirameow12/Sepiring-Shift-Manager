// P06 Emergency cover (UC12, UC13, UC15). Owner: Nur Izyani Najihah.
// Screen draft: P06 on the design canvas, "Screen drafts" page.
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
  title: 'Emergency cover',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('Emergency cover', 'Owner: Nur Izyani Najihah · UC12, UC13, UC15')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>List open coverRequests; select one</li>
        <li>At this outlet: staff with no assignment that day → Assign</li>
        <li>Staff already working that day: show “double booking”, disabled</li>
        <li>“I’ll cover” for the manager</li>
        <li>Relief staff from other outlets: Send request → reliefRequests (Awaiting reply)</li>
        <li>When a relief request is Accepted → Assign</li>
        <li>Assign: add assignment (isCover true), coverRequest Covered, notify</li>
        </ul>
        <p class="muted small">Data: coverRequests, reliefRequests, assignments, staff (other outlets for relief). Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
