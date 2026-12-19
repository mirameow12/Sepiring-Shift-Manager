import './styles/main.css';
import { firebaseReady } from './firebase.js';
import { watchAuth, loadProfile, logout } from './services/authService.js';
import { setProfile } from './services/session.js';
import { startRouter, render } from './router.js';

const app = document.getElementById('app');

if (!firebaseReady) {
  app.innerHTML = `<div class="setup card">
    <h1>Firebase is not set up yet</h1>
    <p>Copy <code>.env.example</code> to <code>.env</code>, fill in the Firebase values from the group chat, then restart <code>npm run dev</code>.</p>
  </div>`;
} else {
  app.innerHTML = '<p class="muted state">Loading…</p>';
  let started = false;

  // Runs on page load and every time someone signs in or out.
  watchAuth(async (user) => {
    if (user) {
      const profile = await loadProfile(user).catch(() => null);
      if (!profile) {
        // Signed in to Firebase but not on the staff list (or deactivated): UC01 exception 5a.
        sessionStorage.setItem('loginError', 'Your staff ID is not on the staff list. Contact the Restaurant Manager.');
        await logout();
        return;
      }
      setProfile(profile);
    } else {
      setProfile(null);
    }
    if (!started) { started = true; startRouter(); } else render();
  });
}
