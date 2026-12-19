import { db } from '../firebase.js';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { COL } from './collections.js';

// UC18 Send notification. Every module calls this after a change, for example:
//   await sendNotification(['SEP-0104', 'SEP-0105'], 'Your swap for Tue 8 Dec was approved.');
// `to` is a list of staff IDs. Use 'ALL' only through sendToAllStaff().
export async function sendNotification(to, message, link = '') {
  const list = Array.isArray(to) ? to : [to];
  if (!list.length) return null;
  return addDoc(collection(db, COL.notifications), {
    to: list,
    message,
    link,              // optional page to open, for example '#/staff/requests'
    sentAt: serverTimestamp(),
    readBy: [],
    deliveryStatus: 'Delivered', // in-app delivery; email can be added later
  });
}

// Used by P03 when the schedule is published.
export async function sendToAllStaff(staffList, message, link = '#/staff/schedule') {
  const ids = staffList.filter((s) => s.isRostered && s.status !== 'Deactivated').map((s) => s.id);
  return sendNotification(ids, message, link);
}
