
import { db } from '../../firebase.js';
import {
  collection, query, where, getDocs, addDoc, serverTimestamp,
} from 'firebase/firestore';

import { COL, SHIFTS, LEAVE_TYPES, STATUS } from '../../services/collections.js';
import { sendNotification } from '../../services/notify.js';
import { pageHeader, toast, esc } from '../../services/ui.js';
import { requestTabs } from '../../layouts/staffLayout.js';
import './P13-apply-leave.css';

const MAX_FILE_SIZE = 5 * 1024 * 1024;
const MAX_COMPRESSED_SIZE = 400 * 1024;

async function compressMCImage(file) {
  const image = await createImageBitmap(file);

  try {
    const canvas = document.createElement('canvas');
    const maxDimension = 1200;

    let width = image.width;
    let height = image.height;

    // Resize while preserving the original aspect ratio.
    if (width > maxDimension || height > maxDimension) {
      const scale = maxDimension / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d');

    if (!context) {
      throw new Error('Unable to process the MC image.');
    }

    context.drawImage(image, 0, 0, width, height);

    let blob = null;

    // Reduce image quality until it fits the size limit.
    for (let quality = 0.8; quality >= 0.4; quality -= 0.1) {
      blob = await new Promise((resolve) => {
        canvas.toBlob(resolve, 'image/jpeg', quality);
      });

      if (blob && blob.size <= MAX_COMPRESSED_SIZE) {
        break;
      }
    }

    // If necessary, reduce image dimensions and try again.
    while (
      blob &&
      blob.size > MAX_COMPRESSED_SIZE &&
      canvas.width > 400
    ) {
      const newWidth = Math.round(canvas.width * 0.8);
      const newHeight = Math.round(canvas.height * 0.8);

      canvas.width = newWidth;
      canvas.height = newHeight;

      const resizedContext = canvas.getContext('2d');

      if (!resizedContext) {
        throw new Error('Unable to resize the MC image.');
      }

      resizedContext.drawImage(
        image,
        0,
        0,
        canvas.width,
        canvas.height
      );

      blob = await new Promise((resolve) => {
        canvas.toBlob(resolve, 'image/jpeg', 0.6);
      });
    }

    if (!blob || blob.size > MAX_COMPRESSED_SIZE) {
      throw new Error(
        'MC image is too large after compression. Please choose a smaller image.'
      );
    }

    // Convert the compressed image into Base64.
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => resolve(reader.result);

      reader.onerror = () => reject(
        new Error('Unable to read the compressed MC image.')
      );

      reader.readAsDataURL(blob);
    });

  } finally {
    // Close the image only after all resizing is complete.
    image.close();
  }
}
export default {
  title: 'Apply for leave or MC',

  render(el, { profile }) {
    let selectedFile = null;
    let affectedShifts = [];
    let loadingShifts = false;

    el.innerHTML = `
      ${pageHeader('Apply for leave or MC', 'UC09')}
      ${requestTabs('/staff/leave')}

      <section class="p13-container">
        <form id="p13-form" class="card p13-form">

          <div class="p13-section">
            <h3>Leave Information</h3>
            <label class="lbl" for="p13-type">Leave type</label>
            <select class="inp" id="p13-type" required>
              <option value="">Select leave type</option>
              <option value="AL">Annual Leave</option>
              <option value="EL">Emergency Leave</option>
              <option value="MC">Medical Leave (MC)</option>
            </select>
          </div>

          <div class="p13-section">
            <h3>Leave Duration</h3>
            <div class="p13-date-grid">
              <div>
                <label class="lbl" for="p13-start">From date</label>
                <input class="inp" type="date" id="p13-start" required>
              </div>
              <div>
                <label class="lbl" for="p13-end">To date</label>
                <input class="inp" type="date" id="p13-end" required>
              </div>
            </div>
            <div id="p13-shifts" class="p13-shifts">
              <p class="muted small">Select your leave dates to see affected shifts.</p>
            </div>
          </div>

          <div class="p13-section">
            <h3>Reason for Leave</h3>
            <label class="lbl" for="p13-reason">Reason</label>
            <textarea class="inp" id="p13-reason" rows="4"
              placeholder="Please explain your reason for requesting leave..."
              required></textarea>
          </div>

          <div class="p13-section" id="p13-mc-section" hidden>
            <h3>Medical Certificate</h3>
            <p class="muted small">Upload a photo of your MC slip. This is required for medical leave.</p>

            <label class="lbl" for="p13-slip">MC slip photo</label>
            <input class="inp" type="file" id="p13-slip"
              accept="image/jpeg,image/png,image/webp">

            <div id="p13-file-preview" class="p13-file-preview">
              <p class="muted small">No file selected.</p>
            </div>
          </div>

          <div class="p13-actions">
            <button type="submit" class="btn" id="p13-submit">
              Submit Leave Request
            </button>
          </div>
        </form>
      </section>
    `;

    const form = el.querySelector('#p13-form');
    const typeInput = el.querySelector('#p13-type');
    const startInput = el.querySelector('#p13-start');
    const endInput = el.querySelector('#p13-end');
    const reasonInput = el.querySelector('#p13-reason');
    const slipInput = el.querySelector('#p13-slip');
    const mcSection = el.querySelector('#p13-mc-section');
    const preview = el.querySelector('#p13-file-preview');
    const shiftsBox = el.querySelector('#p13-shifts');
    const submitButton = el.querySelector('#p13-submit');

    const today = new Date();
    const todayISO = [
      today.getFullYear(),
      String(today.getMonth() + 1).padStart(2, '0'),
      String(today.getDate()).padStart(2, '0'),
    ].join('-');

    startInput.min = todayISO;
    endInput.min = todayISO;

    function updateMCSection() {
      const isMC = typeInput.value === 'MC';
      mcSection.hidden = !isMC;
      slipInput.required = isMC;

      if (!isMC) {
        selectedFile = null;
        slipInput.value = '';
        preview.innerHTML = '<p class="muted small">No file selected.</p>';
      }
    }

    typeInput.addEventListener('change', updateMCSection);

    function validateDates() {
      const start = startInput.value;
      const end = endInput.value;

      if (start && end && end < start) {
        endInput.setCustomValidity('End date cannot be before start date.');
        return false;
      }

      endInput.setCustomValidity('');
      return true;
    }

    async function loadAffectedShifts() {
      const start = startInput.value;
      const end = endInput.value;

      affectedShifts = [];

      if (!start || !end || end < start) {
        shiftsBox.innerHTML =
          '<p class="muted small">Select valid leave dates to see affected shifts.</p>';
        return;
      }

      loadingShifts = true;
      shiftsBox.innerHTML = '<p class="muted small">Checking your published schedule...</p>';

      try {
        const [assignmentSnap, scheduleSnap] = await Promise.all([
          getDocs(query(
            collection(db, COL.assignments),
            where('staffId', '==', profile.id)
          )),
          getDocs(query(
            collection(db, COL.schedules),
            where('outletId', '==', profile.outletId),
            where('status', '==', 'Published')
          )),
        ]);

        const publishedScheduleIds = new Set(
          scheduleSnap.docs.map((d) => d.id)
        );

        affectedShifts = assignmentSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((a) =>
            a.outletId === profile.outletId &&
            publishedScheduleIds.has(a.scheduleId) &&
            a.date >= start &&
            a.date <= end
          )
          .sort((a, b) => a.date.localeCompare(b.date));

        if (!affectedShifts.length) {
          shiftsBox.innerHTML =
            '<p class="muted small">No published shifts found within these dates.</p>';
          return;
        }

        shiftsBox.innerHTML = `
          <h4>Affected Published Shifts (${affectedShifts.length})</h4>
          <div class="p13-shift-list">
            ${affectedShifts.map((shift) => {
              const shiftInfo = SHIFTS[shift.shiftType];
              return `
                <div class="p13-shift-item">
                  <div>
                    <strong>${esc(shift.date)}</strong>
                    <span>${esc(shiftInfo?.label || shift.shiftType)}</span>
                  </div>
                  <span>${esc(shiftInfo?.time || '')}</span>
                </div>
              `;
            }).join('')}
          </div>
        `;
      } catch (err) {
        console.error('Failed to load affected shifts:', err);
        shiftsBox.innerHTML =
          '<p class="muted small">Unable to load your shifts. Please try again.</p>';
      } finally {
        loadingShifts = false;
      }
    }

    startInput.addEventListener('change', () => {
      endInput.min = startInput.value || todayISO;
      validateDates();
      loadAffectedShifts();
    });

    endInput.addEventListener('change', () => {
      validateDates();
      loadAffectedShifts();
    });

    slipInput.addEventListener('change', () => {
      selectedFile = slipInput.files?.[0] || null;

      if (!selectedFile) {
        preview.innerHTML = '<p class="muted small">No file selected.</p>';
        return;
      }

      if (!selectedFile.type.startsWith('image/')) {
        toast('Please select an image file.');
        slipInput.value = '';
        selectedFile = null;
        return;
      }

      if (selectedFile.size > MAX_FILE_SIZE) {
        toast('MC slip must not exceed 5 MB.');
        slipInput.value = '';
        selectedFile = null;
        return;
      }

      const imageURL = URL.createObjectURL(selectedFile);

      preview.innerHTML = `
        <img class="p13-preview-image" src="${imageURL}" alt="MC slip preview">
        <p class="small">${esc(selectedFile.name)}</p>
        <button type="button" class="btn2" id="p13-remove-file">Remove photo</button>
      `;

      preview.querySelector('#p13-remove-file').addEventListener('click', () => {
        URL.revokeObjectURL(imageURL);
        slipInput.value = '';
        selectedFile = null;
        preview.innerHTML = '<p class="muted small">No file selected.</p>';
      });
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();

      if (!validateDates()) {
        endInput.reportValidity();
        return;
      }

      if (!form.reportValidity()) return;

      if (loadingShifts) {
        toast('Please wait while your schedule is checked.');
        return;
      }

      const type = typeInput.value;
      const reason = reasonInput.value.trim();
      const startDate = startInput.value;
      const endDate = endInput.value;

      if (!Object.hasOwn(LEAVE_TYPES, type)) {
        toast('Please select a valid leave type.');
        return;
      }

      if (type === 'MC' && !selectedFile) {
        toast('Please upload your MC slip.');
        return;
      }

      submitButton.disabled = true;
      submitButton.textContent = 'Submitting...';

      try {
        let slipData = '';

        if (type === 'MC' && selectedFile) {
          slipData = await compressMCImage(selectedFile);
        }

        const leaveRef = await addDoc(collection(db, COL.leaveRequests), {
          staffId: profile.id,
          type,
          startDate,
          endDate,
          reason,
          slipUrl: '',
          slipData,
          status: STATUS.pending,
          submittedAt: serverTimestamp(),
          decidedAt: null,
          decisionReason: '',
        });

        try {
          const managerSnap = await getDocs(query(
            collection(db, COL.staff),
            where('outletId', '==', profile.outletId),
            where('appRole', '==', 'manager')
          ));

          const managerIds = managerSnap.docs
            .filter((d) => d.data().status !== 'Deactivated')
            .map((d) => d.id);

          if (managerIds.length) {
            await sendNotification(
              managerIds,
              `${profile.name || 'A staff member'} submitted a ${LEAVE_TYPES[type]} request.`,
              '#/manager/leave'
            );
          }
        } catch (notificationError) {
          console.error('Leave notification failed:', notificationError);
          toast('Request submitted, but manager notification could not be sent.');
        }

        toast('Leave request submitted successfully.');

        form.reset();
        selectedFile = null;
        affectedShifts = [];
        updateMCSection();

        startInput.min = todayISO;
        endInput.min = todayISO;

        shiftsBox.innerHTML =
          '<p class="muted small">Select your leave dates to see affected shifts.</p>';

      } catch (err) {
        console.error('Leave submission failed:', err);
        toast(`Unable to submit request: ${err.message}`);
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Submit Leave Request';
      }
    });
  },
};
