// P12 Request a swap (UC06). Owner: Nur Alya Batrisyia.
// Screen draft: P12 on the design canvas, "Screen drafts" page.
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
  title: 'Request a swap',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('Request a swap', 'Owner: Nur Alya Batrisyia · UC06')}
      ${requestTabs('/staff/swap')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>Pick one of my upcoming shifts (published weeks only)</li>
        <li>Pick a colleague; show what changes for both</li>
        <li>Block: colleague has the same shift, or is on leave</li>
        <li>Reason required</li>
        <li>Save to swapRequests (colleagueStatus waiting) and notify the colleague</li>
        </ul>
        <p class="muted small">Data: assignments, swapRequests, staff. Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
