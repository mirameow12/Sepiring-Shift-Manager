// Hash router: every page lives at a URL like #/manager/schedule or #/staff/home.
// Each route says WHO may open it. This is how the two actors are kept apart:
//   roles: ['manager']  -> Restaurant Manager only (desktop layout with sidebar)
//   roles: ['staff']    -> Kitchen Hands, SK/H, ARMs and relief staff (phone layout with tab bar)
// A person who opens a page that is not for their role is sent to their own home page.
import { getProfile } from './services/session.js';
import { managerLayout } from './layouts/managerLayout.js';
import { staffLayout } from './layouts/staffLayout.js';
import { errorState } from './services/ui.js';

export const HOME = { manager: '/manager/dashboard', staff: '/staff/home' };

// page: the file that draws the page. Each file has one owner (see README).
export const ROUTES = {
  '/login':                  { roles: null, layout: 'none', page: () => import('./pages/auth/P01-login.js') },

  '/manager/dashboard':      { roles: ['manager'], layout: 'manager', page: () => import('./pages/manager/P02-dashboard.js') },
  '/manager/schedule':       { roles: ['manager'], layout: 'manager', page: () => import('./pages/manager/P03-weekly-schedule.js') },
  '/manager/swaps':          { roles: ['manager'], layout: 'manager', page: () => import('./pages/manager/P04-swap-approvals.js') },
  '/manager/leave':          { roles: ['manager'], layout: 'manager', page: () => import('./pages/manager/P05-leave-approvals.js') },
  '/manager/cover':          { roles: ['manager'], layout: 'manager', page: () => import('./pages/manager/P06-emergency-cover.js') },
  '/manager/staff':          { roles: ['manager'], layout: 'manager', page: () => import('./pages/manager/P07-staff-list.js') },
  '/manager/reports':        { roles: ['manager'], layout: 'manager', page: () => import('./pages/manager/P08-reports.js') },
  '/manager/notifications':  { roles: ['manager'], layout: 'manager', page: () => import('./pages/manager/P09-notifications.js') },

  '/staff/home':             { roles: ['staff'], layout: 'staff', page: () => import('./pages/staff/P10-home.js') },
  '/staff/schedule':         { roles: ['staff'], layout: 'staff', page: () => import('./pages/staff/P11-my-schedule.js') },
  '/staff/swap':             { roles: ['staff'], layout: 'staff', page: () => import('./pages/staff/P12-request-swap.js') },
  '/staff/leave':            { roles: ['staff'], layout: 'staff', page: () => import('./pages/staff/P13-apply-leave.js') },
  '/staff/requests':         { roles: ['staff'], layout: 'staff', page: () => import('./pages/staff/P14-my-requests.js') },
  '/staff/relief':           { roles: ['staff'], layout: 'staff', page: () => import('./pages/staff/P15-relief-requests.js') },
  '/staff/notifications':    { roles: ['staff'], layout: 'staff', page: () => import('./pages/staff/P09-notifications.js') },

  // Development only: loads sample data. Not available in the built site.
  '/dev/seed':               { roles: ['manager'], layout: 'manager', dev: true, page: () => import('./dev/seed.js') },
};

let cleanup = null;
let renderCount = 0;

export function currentPath() {
  return (location.hash.replace(/^#/, '').split('?')[0]) || '/';
}

export function currentParams() {
  return new URLSearchParams(location.hash.split('?')[1] || '');
}

export function go(path) {
  if (location.hash === `#${path}`) render();
  else location.hash = path;
}

export async function render() {
  const app = document.getElementById('app');
  const profile = getProfile();
  const path = currentPath();
  let route = ROUTES[path];

  // Guards: signed out -> login. Signed in -> only your own side.
  if (!profile) {
    if (path !== '/login') return go('/login');
  } else {
    const home = HOME[profile.appRole] || HOME.staff;
    if (!route || path === '/login' || path === '/') return go(home);
    if (route.dev && !import.meta.env.DEV) return go(home);
    if (route.roles && !route.roles.includes(profile.appRole)) return go(home);
  }
  route = ROUTES[currentPath()];

  if (typeof cleanup === 'function') cleanup();
  cleanup = null;
  const myRender = ++renderCount;

  let target = app;
  if (route.layout === 'manager') { app.innerHTML = managerLayout(path, profile); target = document.getElementById('page'); }
  else if (route.layout === 'staff') { app.innerHTML = staffLayout(path, profile); target = document.getElementById('page'); }
  else app.innerHTML = '';

  try {
    const mod = await route.page();
    if (myRender !== renderCount) return; // user already moved to another page
    const page = mod.default;
    document.title = `${page.title} · Sepiring Shift Manager`;
    const titleEl = document.getElementById('layout-title');
    if (titleEl) titleEl.textContent = page.title;
    // A page may return a function that stops its listeners (onSnapshot) when you leave.
    cleanup = await page.render(target, { profile, params: currentParams(), go });
  } catch (err) {
    target.innerHTML = errorState(err);
  }
}

export function startRouter() {
  window.addEventListener('hashchange', render);
  render();
}
