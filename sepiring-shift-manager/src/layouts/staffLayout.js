// Staff layout (phone): header on top, page in the middle, tab bar at the bottom.
// Used by Kitchen Hands, Special Kitchen Hand, ARMs and relief staff. Owner: Nur Syarafeena.
import { icon } from './icons.js';
import { logout } from '../services/authService.js';

// Requests tab stays highlighted on all request pages (P12-P15).
const TABS = [
  ['/staff/home', 'Home', 'home', ['/staff/home']],
  ['/staff/schedule', 'Schedule', 'cal', ['/staff/schedule']],
  ['/staff/requests', 'Requests', 'swap', ['/staff/requests', '/staff/swap', '/staff/leave', '/staff/relief']],
  ['/staff/notifications', 'Alerts', 'bell', ['/staff/notifications']],
];

export function staffLayout(path) {
  const tabs = TABS.map(([href, label, ic, paths]) => {
    const on = paths.includes(path);
    return `<a class="tab${on ? ' on' : ''}" href="#${href}"${on ? ' aria-current="page"' : ''}>${icon(ic, 22)}<span>${label}</span></a>`;
  }).join('');
  queueMicrotask(() => document.getElementById('logout')?.addEventListener('click', () => logout()));
  return `<div class="s-shell">
    <header class="s-head">
      <div class="brand"><div class="logo">S</div><div><strong id="layout-title">Sepiring</strong><span>Sepiring Shift Manager</span></div></div>
      <button type="button" id="logout" class="link-btn light">Sign out</button>
    </header>
    <main class="s-main" id="page"></main>
    <nav class="s-tabs" aria-label="Main">${tabs}</nav>
  </div>`;
}

// Segmented control for the Requests pages: requestTabs('/staff/swap')
export function requestTabs(active) {
  const items = [['/staff/requests', 'My requests'], ['/staff/swap', 'Swap'], ['/staff/leave', 'Leave / MC'], ['/staff/relief', 'Relief']];
  return `<div class="seg" role="tablist">${items.map(([href, label]) =>
    `<a role="tab" class="${href === active ? 'on' : ''}" href="#${href}"${href === active ? ' aria-selected="true"' : ''}>${label}</a>`).join('')}</div>`;
}
