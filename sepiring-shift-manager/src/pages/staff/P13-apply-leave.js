// P13 Apply for leave or MC (UC09). Owner: Nur Rihhadatul Aisy.
// Screen draft: P13 on the design canvas, "Screen drafts" page.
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
  title: 'Apply for leave or MC',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('Apply for leave or MC', 'Owner: Nur Rihhadatul Aisy · UC09')}
      ${requestTabs('/staff/leave')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>Type: Annual / Emergency / MC</li>
        <li>From and To dates; end date not before start</li>
        <li>Reason required</li>
        <li>MC: upload slip photo to Storage at mc-slips/{staffId}/{fileName}, save slipUrl</li>
        <li>Show which of my shifts are affected</li>
        <li>Save to leaveRequests (Pending) and notify the manager</li>
        </ul>
        <p class="muted small">Data: leaveRequests, assignments, Firebase Storage. Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
