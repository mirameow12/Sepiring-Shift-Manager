// P01 Log in (UC01). Owner: Nur Syarafeena.
// Staff sign in with their emplX staff ID. After sign-in, main.js loads their staff record
// and the router sends a manager to the dashboard and staff to Home.
import { login } from '../../services/authService.js';
import { esc } from '../../services/ui.js';

const MESSAGES = {
  'auth/invalid-credential': 'Staff ID or password is incorrect. Try again.',
  'auth/wrong-password': 'Staff ID or password is incorrect. Try again.',
  'auth/user-not-found': 'Staff ID or password is incorrect. Try again.',
  'auth/invalid-email': 'Check your staff ID, for example SEP-0104.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes, then try again.',
  'auth/network-request-failed': 'Cannot reach the server. Check your internet connection.',
};

export default {
  title: 'Sign in',
  render(el) {
    const earlier = sessionStorage.getItem('loginError') || '';
    sessionStorage.removeItem('loginError');
    el.innerHTML = `<div class="login">
      <section class="login-side">
        <div class="brand"><div class="logo">S</div><div><strong>Sepiring</strong><span>CRS Restaurants Sdn. Bhd.</span></div></div>
        <div><h1>Shift Manager</h1><p>Weekly schedules, shift swaps, leave and emergency cover in one place.</p></div>
        <p class="small">Attendance and overtime stay in emplX.</p>
      </section>
      <section class="login-main">
        <form id="login-form" novalidate>
          <h2>Sign in</h2>
          <p class="muted">Use your emplX staff ID and password.</p>
          <label class="lbl">Staff ID<input class="inp" id="staffId" autocomplete="username" placeholder="SEP-0104" required></label>
          <label class="lbl">Password<input class="inp" id="password" type="password" autocomplete="current-password" required></label>
          <p class="form-error" id="login-error" role="alert" ${earlier ? '' : 'hidden'}>${esc(earlier)}</p>
          <button class="btn wide" type="submit" id="login-btn">Sign in</button>
          <p class="muted center small">Forgot your password? Ask your Restaurant Manager.</p>
        </form>
      </section>
    </div>`;

    const form = el.querySelector('#login-form');
    const errorEl = el.querySelector('#login-error');
    const btn = el.querySelector('#login-btn');
    const showError = (msg) => { errorEl.textContent = msg; errorEl.hidden = !msg; };

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const staffId = el.querySelector('#staffId').value.trim();
      const password = el.querySelector('#password').value;
      if (!staffId || !password) return showError('Enter your staff ID and password.');
      showError('');
      btn.disabled = true; btn.textContent = 'Signing in…';
      try {
        await login(staffId, password);
        // Nothing else to do: main.js notices the sign-in and opens the right home page.
      } catch (err) {
        showError(MESSAGES[err.code] || 'Sign-in failed. Try again.');
        btn.disabled = false; btn.textContent = 'Sign in';
      }
    });
  },
};
