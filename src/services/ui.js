// Small helpers shared by every page.

// ALWAYS pass names, reasons and other typed-in text through esc() before putting it in innerHTML.
export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const CHIP = {
  Approved: 'ok', Accepted: 'ok', Covered: 'ok', Published: 'ok', Delivered: 'ok', Active: 'ok',
  Pending: 'warn', 'Waiting for colleague': 'warn', 'With manager': 'warn', 'Awaiting reply': 'warn', Open: 'warn', Draft: 'warn',
  Rejected: 'err', Failed: 'err',
  Declined: 'mute', Deactivated: 'mute',
};

// Coloured status label: chip('Approved')
export function chip(status, kind) {
  return `<span class="chip ${kind || CHIP[status] || 'info'}">${esc(status)}</span>`;
}

// Page header used by every page: pageHeader('Weekly schedule', 'Mon 7 – Sun 13 Dec', '<button ...>')
export function pageHeader(title, subtitle = '', actionsHtml = '') {
  return `<header class="page-header">
    <div><h1>${esc(title)}</h1>${subtitle ? `<p class="muted">${esc(subtitle)}</p>` : ''}</div>
    <div class="actions">${actionsHtml}</div>
  </header>`;
}

export function loading(text = 'Loading…') {
  return `<p class="muted state">${esc(text)}</p>`;
}

export function emptyState(text) {
  return `<div class="card empty">${esc(text)}</div>`;
}

export function errorState(err) {
  console.error(err);
  return `<div class="card error" role="alert">Something went wrong: ${esc(err?.message || err)}</div>`;
}

let toastTimer;
// Short confirmation message at the top of the screen: toast('Swap approved.')
export function toast(message) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}
