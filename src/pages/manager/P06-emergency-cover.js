import './P06-emergency-cover.css';
import { db } from '../../firebase.js';
import {
  collection, query, where, getDocs, onSnapshot, addDoc, doc, writeBatch, serverTimestamp,
} from 'firebase/firestore';
import { COL, SHIFTS, STATUS } from '../../services/collections.js';
import { sendNotification } from '../../services/notify.js';
import { esc, chip, toast, loading, emptyState, errorState, pageHeader } from '../../services/ui.js';
import { mondayOf, addDays, toISO, fromISO, shortDate, timeLabel } from '../../services/dates.js';

function dayLabel(date) {
  return date === toISO(new Date()) ? `Today, ${shortDate(date)}` : shortDate(date);
}

function shiftLabel(code) {
  const s = SHIFTS[code];
  return s ? `${s.label} · ${s.time}` : code;
}

export default {
  title: 'Emergency cover',
  render(el, { profile, params }) {
    const outletId = profile.outletId;
    let covers = [];
    let selectedId = params?.get('id') || null;
    let staff = [];
    let outlets = {};
    let day = null;
    let reliefs = [];
    let stopReliefs = null;
    let busy = false;

    el.innerHTML = `
      ${pageHeader('Emergency cover', 'Pick a shift, then assign someone on a rest day, cover it yourself, or ask relief staff.')}
      <div class="p06" id="p06">
        <section class="stack p06-list" id="p06-list" aria-label="Shifts needing cover">${loading()}</section>
        <section class="card p06-detail" id="p06-detail">${loading()}</section>
      </div>`;
    const listEl = el.querySelector('#p06-list');
    const detailEl = el.querySelector('#p06-detail');

    const nameOf = (id) => staff.find((p) => p.id === id)?.name || id;
    const selected = () => covers.find((c) => c.id === selectedId) || null;

    async function loadStaff() {
      const [staffSnap, outletSnap] = await Promise.all([
        getDocs(collection(db, COL.staff)),
        getDocs(collection(db, COL.outlets)),
      ]);
      staff = staffSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      outlets = Object.fromEntries(outletSnap.docs.map((d) => [d.id, d.data().name || d.id]));
    }

    async function loadDay(cover) {
      const scheduleId = `${outletId}_${toISO(mondayOf(fromISO(cover.date)))}`;
      const [daySnap, weekSnap, leaveSnap] = await Promise.all([
        getDocs(query(collection(db, COL.assignments), where('date', '==', cover.date))),
        getDocs(query(collection(db, COL.assignments), where('scheduleId', '==', scheduleId))),
        getDocs(query(collection(db, COL.leaveRequests), where('status', '==', STATUS.approved))),
      ]);
      const onLeave = new Set(leaveSnap.docs.map((d) => d.data())
        .filter((l) => cover.date >= l.startDate && cover.date <= l.endDate)
        .map((l) => l.staffId));
      day = {
        coverId: cover.id,
        working: daySnap.docs.map((d) => d.data()),
        week: weekSnap.docs.map((d) => d.data()),
        onLeave,
      };
    }

    function watchReliefs(coverId) {
      if (stopReliefs) stopReliefs();
      reliefs = [];
      stopReliefs = onSnapshot(
        query(collection(db, COL.reliefRequests), where('coverId', '==', coverId)),
        (snap) => { reliefs = snap.docs.map((d) => ({ id: d.id, ...d.data() })); drawDetail(); },
        (err) => { detailEl.innerHTML = errorState(err); },
      );
    }

    function drawList() {
      const weekAgo = toISO(addDays(new Date(), -7));
      const open = covers.filter((c) => c.status === STATUS.open)
        .sort((a, b) => a.date.localeCompare(b.date) || a.shiftType.localeCompare(b.shiftType));
      const done = covers.filter((c) => c.status === STATUS.covered && c.date >= weekAgo)
        .sort((a, b) => b.date.localeCompare(a.date));
      const shown = [...open, ...done];

      if (!shown.length) {
        listEl.innerHTML = `<h2 class="p06-h">Shifts needing cover</h2>${emptyState('No shifts need cover right now.')}`;
        return;
      }
      listEl.innerHTML = `<h2 class="p06-h">Shifts needing cover</h2>` + shown.map((c) => `
        <button type="button" class="card p06-item${c.id === selectedId ? ' on' : ''}" data-pick="${esc(c.id)}"
          ${c.id === selectedId ? 'aria-current="true"' : ''}>
          <span class="p06-item-top"><strong>${esc(dayLabel(c.date))}</strong>${chip(c.status)}</span>
          <span>${esc(shiftLabel(c.shiftType))}</span>
          <span class="muted small">${c.status === STATUS.covered
            ? `Covered by ${esc(nameOf(c.assignedTo))}`
            : esc(c.reason || '')}</span>
        </button>`).join('');
    }

    function row({ name, sub, chipHtml = '', button = '' }) {
      return `<div class="p06-row">
        <div class="p06-who"><strong>${esc(name)}</strong><span class="muted small">${esc(sub)}</span></div>
        <div class="p06-act">${chipHtml}${button}</div>
      </div>`;
    }

    function drawDetail() {
      const cover = selected();
      if (!cover) { detailEl.innerHTML = '<p class="muted">Pick a shift on the left to find cover.</p>'; return; }
      if (!day || day.coverId !== cover.id) { detailEl.innerHTML = loading(); return; }

      const head = `<header class="p06-head">
        <h2>${esc(dayLabel(cover.date))} · ${esc(SHIFTS[cover.shiftType]?.label || cover.shiftType)} (${esc(SHIFTS[cover.shiftType]?.time || '')})</h2>
        <p class="muted small">${esc(cover.reason || '')}${cover.createdAt ? ` · opened ${esc(timeLabel(cover.createdAt))}` : ''}</p>
      </header>`;

      if (cover.status === STATUS.covered) {
        detailEl.innerHTML = `${head}<p class="p06-done">${chip('Covered')} Covered by <strong>${esc(nameOf(cover.assignedTo))}</strong>.</p>`;
        return;
      }

      const shiftOf = (staffId) => day.working.find((a) => a.staffId === staffId);
      const shiftsThisWeek = (staffId) => day.week.filter((a) => a.staffId === staffId).length;

      const rank = (p) => (day.onLeave.has(p.id) ? 2 : shiftOf(p.id) ? 1 : 0);
      const here = staff
        .filter((p) => p.outletId === outletId && p.appRole !== 'manager' && p.isRostered && p.status !== 'Deactivated')
        .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
      const hereRows = here.map((p) => {
        const sub = p.position || '';
        if (day.onLeave.has(p.id)) {
          return row({ name: p.name, sub: `${sub} · On leave`, chipHtml: chip('On leave', 'mute') });
        }
        const a = shiftOf(p.id);
        if (a) {
          return row({
            name: p.name,
            sub: `${sub} · On ${SHIFTS[a.shiftType]?.label || a.shiftType} that day`,
            chipHtml: chip('Double booking', 'err'),
            button: '<button type="button" class="btn2" disabled>Assign</button>',
          });
        }
        return row({
          name: p.name,
          sub: `${sub} · Rest day · ${shiftsThisWeek(p.id)} shifts this week`,
          button: `<button type="button" class="btn2" data-assign="${esc(p.id)}">Assign</button>`,
        });
      }).join('');

      const me = row({
        name: 'Cover it myself',
        sub: `${profile.name} · ${profile.position || 'Restaurant Manager'}`,
        button: shiftOf(profile.id)
          ? '<button type="button" class="btn2" disabled>On shift</button>'
          : `<button type="button" class="btn2" data-assign="${esc(profile.id)}">I’ll cover</button>`,
      });

      const reliefRank = (p) => {
        if (shiftOf(p.id)) return 4;
        const st = reliefs.find((r) => r.reliefStaffId === p.id)?.status;
        return st === STATUS.accepted ? 0 : st === STATUS.awaiting ? 1 : st === STATUS.declined ? 3 : 2;
      };
      const relief = staff
        .filter((p) => p.outletId && p.outletId !== outletId && p.appRole !== 'manager' && p.status !== 'Deactivated')
        .sort((a, b) => reliefRank(a) - reliefRank(b) || a.name.localeCompare(b.name));
      const reliefRows = relief.map((p) => {
        const sub = `${p.position || ''} · ${outlets[p.outletId] || p.outletId}`;
        const req = reliefs.filter((r) => r.reliefStaffId === p.id)
          .sort((a, b) => (b.sentAt?.toMillis?.() || 0) - (a.sentAt?.toMillis?.() || 0))[0];
        const a = shiftOf(p.id);
        if (a) {
          return row({ name: p.name, sub, chipHtml: chip(`Rostered at ${outlets[a.outletId] || a.outletId} · double booking`, 'err') });
        }
        if (req?.status === STATUS.accepted) {
          return row({
            name: p.name, sub, chipHtml: chip('Accepted'),
            button: `<button type="button" class="btn ok" data-assign="${esc(p.id)}">Assign</button>`,
          });
        }
        if (req?.status === STATUS.awaiting) {
          return row({ name: p.name, sub, chipHtml: chip('Awaiting reply') });
        }
        if (req?.status === STATUS.declined) {
          return row({
            name: p.name, sub: req.note ? `${sub} · “${req.note}”` : sub, chipHtml: chip('Declined'),
          });
        }
        return row({
          name: p.name, sub, chipHtml: chip('Available', 'mute'),
          button: `<button type="button" class="btn2" data-send="${esc(p.id)}">Send request</button>`,
        });
      }).join('');

      detailEl.innerHTML = `${head}
        <h3 class="p06-sub">At this outlet</h3>
        ${hereRows || '<p class="muted small">No rostered staff at this outlet.</p>'}
        ${me}
        <h3 class="p06-sub">Relief staff from other outlets</h3>
        ${reliefRows || '<p class="muted small">No relief staff found.</p>'}`;
    }

    async function assign(staffId) {
      const cover = selected();
      if (!cover || cover.status !== STATUS.open) return;
      const scheduleId = `${cover.outletId}_${toISO(mondayOf(fromISO(cover.date)))}`;
      const assignmentId = `${scheduleId}_${staffId}_${cover.date}`;

      const batch = writeBatch(db);
      batch.set(doc(db, COL.assignments, assignmentId), {
        scheduleId, outletId: cover.outletId, staffId, date: cover.date, shiftType: cover.shiftType, isCover: true,
      });
      batch.update(doc(db, COL.coverRequests, cover.id), { status: STATUS.covered, assignedTo: staffId });
      await batch.commit();

      const when = `${dayLabel(cover.date)}, ${SHIFTS[cover.shiftType]?.label} (${SHIFTS[cover.shiftType]?.time})`;
      if (staffId !== profile.id) {
        await sendNotification([staffId], `You are assigned to cover ${when}.`, '#/staff/schedule');
      }
      const waiting = reliefs.filter((r) => r.status === STATUS.awaiting && r.reliefStaffId !== staffId).map((r) => r.reliefStaffId);
      if (waiting.length) await sendNotification(waiting, `The ${when} shift at ${outlets[cover.outletId] || cover.outletId} has been covered. Thank you.`, '#/staff/relief');

      toast(staffId === profile.id ? 'You are covering this shift.' : `${nameOf(staffId)} is assigned and notified.`);
    }

    async function sendRequest(staffId) {
      const cover = selected();
      if (!cover) return;
      await addDoc(collection(db, COL.reliefRequests), {
        coverId: cover.id, reliefStaffId: staffId, status: STATUS.awaiting, note: '',
        sentAt: serverTimestamp(), respondedAt: null,
      });
      await sendNotification([staffId],
        `${outlets[cover.outletId] || cover.outletId} needs cover on ${dayLabel(cover.date)}, ${SHIFTS[cover.shiftType]?.label} (${SHIFTS[cover.shiftType]?.time}). Can you help?`,
        '#/staff/relief');
      toast(`Request sent to ${nameOf(staffId)}.`);
    }

    async function pick(id) {
      selectedId = id;
      drawList();
      day = null;
      drawDetail();
      const cover = selected();
      if (!cover) return;
      watchReliefs(cover.id);
      await loadDay(cover);
      if (selectedId === id) drawDetail();
    }

    async function run(task) {
      if (busy) return;
      busy = true;
      try { await task(); } catch (err) { detailEl.insertAdjacentHTML('afterbegin', errorState(err)); }
      busy = false;
    }

    el.querySelector('#p06').addEventListener('click', (e) => {
      const pickBtn = e.target.closest('[data-pick]');
      if (pickBtn) return run(() => pick(pickBtn.dataset.pick));
      const assignBtn = e.target.closest('[data-assign]');
      if (assignBtn) { assignBtn.disabled = true; return run(() => assign(assignBtn.dataset.assign)); }
      const sendBtn = e.target.closest('[data-send]');
      if (sendBtn) { sendBtn.disabled = true; return run(() => sendRequest(sendBtn.dataset.send)); }
    });

    let stopCovers = null;
    run(async () => {
      await loadStaff();
      stopCovers = onSnapshot(
        query(collection(db, COL.coverRequests), where('outletId', '==', outletId)),
        async (snap) => {
          covers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          if (!selected()) selectedId = covers.filter((c) => c.status === STATUS.open)
            .sort((a, b) => a.date.localeCompare(b.date))[0]?.id || null;
          drawList();
          const cover = selected();
          if (cover && (!day || day.coverId !== cover.id)) {
            watchReliefs(cover.id);
            await loadDay(cover);
          } else if (cover) {
            await loadDay(cover);
          }
          drawDetail();
        },
        (err) => { listEl.innerHTML = errorState(err); },
      );
    });

    return () => {
      if (stopCovers) stopCovers();
      if (stopReliefs) stopReliefs();
    };
  },
};
