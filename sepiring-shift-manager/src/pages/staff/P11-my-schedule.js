// P11 My schedule (UC05). Owner: Mira Sofea.
// Screen draft: P11 on the design canvas, "Screen drafts" page.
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
  title: 'My schedule',
  render(el, { profile }) {
    el.innerHTML = `
      ${pageHeader('My schedule', 'Owner: Mira Sofea · UC05')}
      <section class="card todo">
        <h2>To build</h2>
        <ul>
        <li>This week / Next week switch</li>
        <li>One row per day: Opening, Closing or Rest day, today highlighted</li>
        <li>Next week shows “Not published yet” until status is Published</li>
        <li>Total shifts and hours for the week</li>
        </ul>
        <p class="muted small">Data: schedules (status), assignments (staffId = me). Fields are listed in docs/DATA-MODEL.md.</p>
      </section>`;
  },
};
