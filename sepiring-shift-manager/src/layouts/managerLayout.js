// Restaurant Manager layout (desktop): sidebar on the left, page on the right.
// Owner: Nur Syarafeena. Matches the screen drafts P02-P09.
import { icon } from './icons.js';
import { esc } from '../services/ui.js';
import { logout } from '../services/authService.js';

const NAV = [
  ['/manager/dashboard', 'Dashboard', 'dash'],
  ['/manager/schedule', 'Weekly schedule', 'cal'],
  ['/manager/swaps', 'Swap approvals', 'swap'],
  ['/manager/leave', 'Leave and MC', 'leave'],
  ['/manager/cover', 'Emergency cover', 'cover'],
  ['/manager/staff', 'Staff list', 'staff'],
  ['/manager/reports', 'Reports', 'rep'],
  ['/manager/notifications', 'Notifications', 'bell'],
];

export function managerLayout(path, profile) {
  const links = NAV.map(([href, label, ic]) =>
    `<a class="nav${href === path ? ' on' : ''}" href="#${href}"${href === path ? ' aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`
  ).join('');
  const dev = import.meta.env.DEV ? `<a class="nav dev" href="#/dev/seed">Load sample data (dev)</a>` : '';
  queueMicrotask(() => document.getElementById('logout')?.addEventListener('click', () => logout()));
  return `<div class="m-shell">
    <aside class="m-side">
      <div class="brand"><div class="logo">S</div><div><strong>Sepiring</strong><span>Shift Manager</span></div></div>
      <nav aria-label="Main">${links}${dev}</nav>
      <div class="me"><strong>${esc(profile.name)}</strong><span>${esc(profile.position || 'Restaurant Manager')}</span>
        <button type="button" id="logout" class="link-btn">Sign out</button></div>
    </aside>
    <main class="m-main" id="page"></main>
  </div>`;
}
