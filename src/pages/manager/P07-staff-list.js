
import { db } from '../../firebase.js';
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  runTransaction
} from 'firebase/firestore';

import { COL } from '../../services/collections.js';
import {
  pageHeader,
  esc,
  chip,
  toast,
  loading,
  errorState
} from '../../services/ui.js';

import './P07-staff-list.css';

const POSITIONS = [
  'Restaurant Manager',
  'Assistant Restaurant Manager',
  'Special Kitchen Hand',
  'Kitchen Hand',
  'Admin Assistant'
];

export default {
  title: 'Staff list',

  render(el, { profile }) {
    if (profile?.appRole !== 'manager' || !profile.outletId) {
      el.innerHTML =
        pageHeader('Staff list') +
        errorState('Manager outlet access is required.');
      return;
    }

    const outletId = profile.outletId;
    const staffRef = collection(db, COL.staff);

    let staff = [];
    let busy = false;
    let disposed = false;
    let loaded = false;

    el.innerHTML = `
      ${pageHeader(
        'Staff list',
        '',
        '<button type="button" class="btn" data-p07-add disabled>Add staff</button>'
      )}

      <div class="p07">
        <section class="card p07-list">

          <div class="p07-filters">

            <label class="lbl">
              Search
              <input
                class="inp"
                type="search"
                data-p07-search
                placeholder="Name or staff ID"
              >
            </label>

            <label class="lbl">
              Role
              <select class="inp" data-p07-role>
                <option value="">All roles</option>
              </select>
            </label>

          </div>

          <div
            data-p07-table
            class="table-wrap"
            aria-live="polite"
          >
            ${loading('Loading staff…')}
          </div>

        </section>

        <aside class="card p07-editor" data-p07-editor>
          <h2>Staff details</h2>
          <p class="muted small">
            Select Edit next to a staff member,
            or Add staff to create a record.
          </p>
        </aside>

      </div>
    `;

    const by = selector => el.querySelector(selector);

    const search = by('[data-p07-search]');
    const role = by('[data-p07-role]');
    const table = by('[data-p07-table]');
    const editor = by('[data-p07-editor]');
    const add = by('[data-p07-add]');

    const subtitle = document.createElement('p');
    subtitle.className = 'muted';
    subtitle.textContent = 'Loading staff…';

    el.querySelector('.page-header > div')
      .appendChild(subtitle);

    function positions() {
      return [
        ...new Set([
          ...POSITIONS,
          ...staff.map(s => s.position).filter(Boolean)
        ])
      ].sort();
    }

    // Display staff table
    function drawTable() {
      const term = search.value.trim().toLowerCase();

      const filtered = staff.filter(s =>
        (!role.value || s.position === role.value) &&
        (
          !term ||
          s.id.toLowerCase().includes(term) ||
          String(s.name ?? '').toLowerCase().includes(term)
        )
      );

      const rosteredCount = staff.filter(
        s => s.status === 'Active' && s.isRostered === true
      ).length;

      subtitle.textContent =
        `${staff.length} staff at this outlet · ` +
        `${rosteredCount} on the weekly schedule`;

      table.innerHTML = `
        <table class="tbl p07-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Staff ID</th>
              <th>Role</th>
              <th>Phone</th>
              <th>Rostered</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>

          <tbody>
            ${
              filtered.length
                ? filtered.map(s => `
                  <tr>
                    <td>
                      <strong>${esc(s.name)}</strong>
                    </td>

                    <td class="muted">
                      ${esc(s.id)}
                    </td>

                    <td>
                      ${esc(s.position)}
                    </td>

                    <td class="muted">
                      ${esc(s.phone || '—')}
                    </td>

                    <td>
                      ${chip(
                        s.status === 'Active' &&
                        s.isRostered === true
                          ? 'Yes'
                          : 'No',
                        s.status === 'Active' &&
                        s.isRostered === true
                          ? 'ok'
                          : 'mute'
                      )}
                    </td>

                    <td>
                      ${chip(s.status || 'Unknown')}
                    </td>

                    <td>
                      <button
                        type="button"
                        class="btn2 p07-edit"
                        data-edit="${esc(s.id)}"
                        ${busy ? 'disabled' : ''}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                `).join('')
                : `
                  <tr>
                    <td colspan="7" class="center muted">
                      No staff found.
                    </td>
                  </tr>
                `
            }
          </tbody>
        </table>
      `;
    }

    // Update available role filters
    function refreshRoles() {
      const old = role.value;

      role.innerHTML =
        '<option value="">All roles</option>' +
        positions().map(p => `
          <option value="${esc(p)}">
            ${esc(p)}
          </option>
        `).join('');

      if (positions().includes(old)) {
        role.value = old;
      }
    }

    // Add or edit staff form
    function openForm(record = null) {
      if (busy || !loaded) return;

      const editing = Boolean(record);
      const inactive = record?.status === 'Deactivated';
      const protectedManager = record?.appRole === 'manager';

      editor.innerHTML = `
        <h2>${editing ? 'Edit staff' : 'Add staff'}</h2>

        <form class="stack" data-p07-form>

          <label class="lbl">
            Full name
            <input
              class="inp"
              name="name"
              value="${esc(record?.name)}"
              required
              maxlength="120"
            >
          </label>

          <label class="lbl">
            Staff ID (same as emplX)
            <input
              class="inp"
              name="staffId"
              value="${esc(record?.id)}"
              placeholder="SEP-0104"
              required
              maxlength="80"
              ${editing ? 'readonly' : ''}
            >
          </label>

          <label class="lbl">
            Role
            <select class="inp" name="position" required>
              <option value="">Select role</option>

              ${positions().map(p => `
                <option
                  value="${esc(p)}"
                  ${record?.position === p ? 'selected' : ''}
                >
                  ${esc(p)}
                </option>
              `).join('')}

            </select>
          </label>

          <label class="lbl">
            Phone
            <input
              class="inp"
              name="phone"
              type="tel"
              value="${esc(record?.phone)}"
              maxlength="40"
              required
            >
          </label>

          <label class="p07-check">
            <input
              type="checkbox"
              name="isRostered"
              ${
                record
                  ? record.isRostered && !inactive
                    ? 'checked'
                    : ''
                  : 'checked'
              }
              ${inactive ? 'disabled' : ''}
            >
            Show on the weekly schedule
          </label>

          <p class="form-error" role="alert" hidden></p>

          <div class="p07-buttons">

            <button type="submit" class="btn ok">
              ${editing ? 'Save' : 'Add staff'}
            </button>

            ${
              editing && !inactive && !protectedManager
                ? `
                  <button
                    type="button"
                    class="btn2 danger"
                    data-deactivate
                  >
                    Deactivate
                  </button>
                `
                : ''
            }

            <button
              type="button"
              class="btn2"
              data-cancel
            >
              Cancel
            </button>

          </div>

          <p class="muted small">
            ${
              editing
                ? 'Deactivation keeps the staff record and its history. Review any already assigned future shifts separately.'
                : 'The login account for a new staff member must be created separately in Firebase Authentication.'
            }
          </p>

        </form>
      `;

      const form = editor.querySelector('form');
editor.scrollIntoView({
  behavior: 'smooth',
  block: 'nearest'
});

form.elements.name.focus({
  preventScroll: true
});
      form.querySelector('[data-cancel]').onclick = () => {
        if (!busy) resetEditor();
      };

      // Save staff details
      form.onsubmit = async event => {
        event.preventDefault();

        if (busy) return;

        const name = form.elements.name.value.trim();
        const id = form.elements.staffId.value.trim();
        const position = form.elements.position.value;
        const phone = form.elements.phone.value.trim();
        const rostered = form.elements.isRostered.checked;

        if (
          !name ||
          !id ||
          !position ||
          !phone ||
          !/^[A-Za-z0-9_-]+$/.test(id)
        ) {
          showError(
            form,
            'Enter all details. Staff ID may contain letters, numbers, hyphens and underscores only.'
          );
          return;
        }

        await perform(
          form,
          async () => {
            await runTransaction(db, async tx => {
              const ref = doc(staffRef, id);
              const snapshot = await tx.get(ref);

              if (editing) {
                if (
                  !snapshot.exists() ||
                  snapshot.data().outletId !== outletId
                ) {
                  throw new Error(
                    'Staff record is no longer available at this outlet.'
                  );
                }

                const current = snapshot.data();

                tx.update(ref, {
                  name,
                  position,
                  phone,
                  isRostered:
                    current.status === 'Active' && rostered
                });

              } else {
                if (snapshot.exists()) {
                  throw new Error('That Staff ID already exists.');
                }

                tx.set(ref, {
                  name,
                  position,
                  phone,
                  isRostered: rostered,
                  outletId,
                  appRole: 'staff',
                  status: 'Active'
                });
              }
            });
          },

          editing
            ? 'Staff details saved.'
            : 'Staff record added. Create the login account separately.'
        );
      };

      // Deactivate staff
      const deactivate = form.querySelector('[data-deactivate]');

      if (deactivate) {
        deactivate.onclick = async () => {
          if (
            busy ||
            !window.confirm(
              `Deactivate ${record.name || record.id}? History will be retained.`
            )
          ) {
            return;
          }

          await perform(
            form,
            async () => {
              await runTransaction(db, async tx => {
                const ref = doc(staffRef, record.id);
                const snapshot = await tx.get(ref);

                if (
                  !snapshot.exists() ||
                  snapshot.data().outletId !== outletId
                ) {
                  throw new Error(
                    'Staff record is no longer available at this outlet.'
                  );
                }

                if (snapshot.data().appRole === 'manager') {
                  throw new Error(
                    'Manager accounts must be managed separately.'
                  );
                }

                tx.update(ref, {
                  status: 'Deactivated',
                  isRostered: false
                });
              });
            },

            'Staff deactivated. Review future assigned shifts.'
          );
        };
      }
    }

    // Reset editor
    function resetEditor() {
      editor.innerHTML = `
        <h2>Staff details</h2>
        <p class="muted small">
          Select Edit next to a staff member,
          or Add staff to create a record.
        </p>
      `;
    }

    // Display form validation error
    function showError(form, message) {
      const error = form.querySelector('.form-error');

      error.textContent = message;
      error.hidden = false;
    }

    // Prevent repeated submissions
    async function perform(form, action, message) {
      busy = true;
      add.disabled = true;

      form.querySelectorAll('button')
        .forEach(button => button.disabled = true);

      drawTable();

      try {
        await action();

        if (!disposed) {
          toast(message);
          resetEditor();
        }

      } catch (err) {
        if (!disposed) {
          showError(
            form,
            err.message || 'Unable to save staff.'
          );
        }

      } finally {
        busy = false;

        if (!disposed) {
          add.disabled = !loaded;

          form.querySelectorAll('button')
            .forEach(button => button.disabled = false);

          if (loaded) drawTable();
        }
      }
    }

    // Search and role filter event listeners
    search.oninput = () => {
      if (loaded) drawTable();
    };

    role.onchange = () => {
      if (loaded) drawTable();
    };

    add.onclick = () => openForm();

    table.onclick = event => {
      const button = event.target.closest('[data-edit]');

      if (!button || busy) return;

      const record = staff.find(
        s => s.id === button.dataset.edit
      );

      if (record) openForm(record);
    };

    // Load staff from Firebase Firestore
    const unsubscribe = onSnapshot(
      query(
        staffRef,
        where('outletId', '==', outletId)
      ),

      snapshot => {
        if (disposed) return;

        staff = snapshot.docs
          .map(d => ({
            ...d.data(),
            id: d.id
          }))
          .sort((a, b) =>
            (a.status === 'Deactivated') -
            (b.status === 'Deactivated') ||
            a.id.localeCompare(b.id)
          );

        loaded = true;
        add.disabled = busy;

        refreshRoles();
        drawTable();
      },

      err => {
        if (disposed) return;

        loaded = false;
        add.disabled = true;

        subtitle.textContent = 'Unable to load staff';
        table.innerHTML = errorState(err);
      }
    );

    // Stop listener when leaving P07
    return () => {
      disposed = true;
      unsubscribe();
    };
  }
};
