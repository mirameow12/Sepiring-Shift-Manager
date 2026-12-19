// Shared by P09 manager and P09 staff (UC18). Owner: Nur Syarafeena.
// This is a WORKED EXAMPLE of a finished page: live Firestore data, loading/empty/error states,
// escaping user text, and stopping the listener when the user leaves. Copy this pattern.
import { db } from '../firebase.js';
import { collection, query, where, orderBy, limit, onSnapshot, updateDoc, doc, arrayUnion } from 'firebase/firestore';
import { COL } from '../services/collections.js';
import { esc, chip, loading, emptyState, errorState, toast } from '../services/ui.js';
import { timeLabel } from '../services/dates.js';

export function renderNotifications(el, profile, { manager }) {
  el.innerHTML = `
    <header class="page-header">
      <div><h1>Notifications</h1>
      <p class="muted">${manager ? 'Everything the system has sent: schedule changes and request decisions.' : 'Updates about your shifts and requests.'}</p></div>
      ${manager ? '' : '<div class="actions"><button type="button" class="btn2" id="mark-all">Mark all read</button></div>'}
    </header>
    <section class="card" id="list">${loading()}</section>`;

  const listEl = el.querySelector('#list');
  // Manager sees every notification; staff only those sent to them.
  const q = manager
    ? query(collection(db, COL.notifications), orderBy('sentAt', 'desc'), limit(100))
    : query(collection(db, COL.notifications), where('to', 'array-contains', profile.id));

  let items = [];
  const stop = onSnapshot(q, (snap) => {
    items = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.sentAt?.toMillis?.() || 0) - (a.sentAt?.toMillis?.() || 0));
    if (!items.length) { listEl.innerHTML = emptyState('No notifications yet.'); return; }
    listEl.innerHTML = items.map((n) => {
      const unread = !manager && !(n.readBy || []).includes(profile.id);
      return `<div class="notif${unread ? ' unread' : ''}">
        <span class="dot" aria-hidden="true"></span>
        <div class="body">
          <span class="msg">${n.link ? `<a href="${esc(n.link)}">${esc(n.message)}</a>` : esc(n.message)}</span>
          <span class="muted small">${esc(timeLabel(n.sentAt))}${manager ? ` · To: ${esc((n.to || []).join(', '))}` : ''}</span>
        </div>
        ${manager ? chip(n.deliveryStatus || 'Delivered') : ''}
      </div>`;
    }).join('');
  }, (err) => { listEl.innerHTML = errorState(err); });

  el.querySelector('#mark-all')?.addEventListener('click', async () => {
    const unread = items.filter((n) => !(n.readBy || []).includes(profile.id));
    await Promise.all(unread.map((n) => updateDoc(doc(db, COL.notifications, n.id), { readBy: arrayUnion(profile.id) })));
    toast(unread.length ? 'All marked as read.' : 'Nothing new.');
  });

  return stop; // the router calls this when you leave the page
}
