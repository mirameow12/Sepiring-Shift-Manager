// P07 Staff list (UC16). Owner: Nur Syarafeena.
// Screen draft: P07 on the design canvas, "Screen drafts" page.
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
  title: 'Staff list',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('Staff list', 'Owner: Nur Syarafeena · UC16')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>Table of staff with search and role filter</li>
        <li>Add staff (staff ID = emplX ID, name, position, phone, rostered)</li>
        <li>Edit staff</li>
        <li>Deactivate (status Deactivated; keep history)</li>
        <li>Note: the login account for a new staff member is added in Firebase Authentication</li>
        </ul>
        <p class="muted small">Data: staff. Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
