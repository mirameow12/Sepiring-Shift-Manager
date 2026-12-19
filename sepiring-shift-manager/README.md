# Sepiring Shift Manager System

ISP550 Group 3 (CDCS2596D). A web app for Sepiring (CRS Restaurants Sdn. Bhd.) to plan weekly shifts,
handle shift swaps, leave and MC, and find emergency cover. The manager uses it on a laptop; staff use it on their phones.

Built with **Vite + JavaScript + Firebase** (Authentication, Firestore, Storage, Hosting).

## How the two actors work

| | Restaurant Manager | Staff (K/H, SK/H, ARM, relief staff) |
|---|---|---|
| Pages | `#/manager/...` (P02–P09) | `#/staff/...` (P09–P15) |
| Layout | Desktop, sidebar on the left | Phone, tab bar at the bottom |
| Decided by | `appRole: "manager"` in their staff record | `appRole: "staff"` |

Everyone signs in on the same page (P01). `src/main.js` loads their record from the `staff` collection, and
`src/router.js` sends a manager to the dashboard and staff to Home. Every route lists the roles allowed to open it;
anyone else is sent back to their own home page. `firestore.rules` checks the same role on the server, so staff
cannot change data that only the manager may change.

## Run it on your laptop

1. Install [Node.js](https://nodejs.org) (version 20 or newer).
2. Clone the repo and install:
   ```bash
   git clone <repo url>
   cd sepiring-shift-manager
   npm install
   ```
3. Copy `.env.example` to `.env` and paste in the Firebase values from the group chat. **Never commit `.env`.**
4. Start it:
   ```bash
   npm run dev
   ```
   Open the link it prints (usually http://localhost:5173).

## One-time Firebase setup (done once by the repo owner)

1. Create a project at https://console.firebase.google.com and add a **Web app**. Copy its config into `.env`.
2. **Authentication** › Sign-in method › enable **Email/Password**.
3. **Authentication** › Users › add accounts. Email = staff ID in small letters + `@sepiring.test`:
   | Staff ID | Email | Who |
   |---|---|---|
   | SEP-0100 | sep-0100@sepiring.test | Rosmah Ali, Restaurant Manager |
   | SEP-0104 | sep-0104@sepiring.test | Aina Sofea, Kitchen Hand |
   | SEP-0105 | sep-0105@sepiring.test | Hakim Zulkifli, Kitchen Hand |
   | SEP-0201 | sep-0201@sepiring.test | Azlan Hamid, relief staff (Outlet B) |

   Use one shared test password for all of them, for example `sepiring123`. Add more staff IDs from `src/dev/seed.js` if you need them.
4. **Firestore Database** › create it. Then add ONE document by hand so the first manager exists:
   collection `staff`, document ID `SEP-0100`, fields `name: "Rosmah Ali"`, `appRole: "manager"`, `status: "Active"`.
5. **Storage** › get started (for MC slip photos).
6. Deploy the security rules (needs the Firebase CLI: `npm install -g firebase-tools`, then `firebase login`):
   ```bash
   firebase use --add          # pick your project
   firebase deploy --only firestore:rules,storage
   ```
7. Run `npm run dev`, sign in as **SEP-0100**, click **Load sample data (dev)** at the bottom of the sidebar.

Sign in as SEP-0104 on your phone width (or browser dev tools › phone view) to see the staff side.

## Who builds what

Each page is one file. Only edit your own files; the TODO card in each file lists what the page must do.
Screen drafts: the design canvas, page "Screen drafts P01-P15".

| Page | File | Owner |
|---|---|---|
| P01 Log in | `src/pages/auth/P01-login.js` | Nur Syarafeena (done) |
| P02 Dashboard | `src/pages/manager/P02-dashboard.js` | Nur Izyani Najihah |
| P03 Weekly schedule | `src/pages/manager/P03-weekly-schedule.js` | Mira Sofea |
| P04 Swap approvals | `src/pages/manager/P04-swap-approvals.js` | Nur Alya Batrisyia |
| P05 Leave and MC approvals | `src/pages/manager/P05-leave-approvals.js` | Nur Rihhadatul Aisy |
| P06 Emergency cover | `src/pages/manager/P06-emergency-cover.js` | Nur Izyani Najihah |
| P07 Staff list | `src/pages/manager/P07-staff-list.js` | Nur Syarafeena |
| P08 Reports | `src/pages/manager/P08-reports.js` | Nur Syarafeena |
| P09 Notifications | `src/pages/manager/P09-notifications.js`, `src/pages/staff/P09-notifications.js` | Nur Syarafeena (done, use as an example) |
| P10 Home | `src/pages/staff/P10-home.js` | Mira Sofea |
| P11 My schedule | `src/pages/staff/P11-my-schedule.js` | Mira Sofea |
| P12 Request a swap | `src/pages/staff/P12-request-swap.js` | Nur Alya Batrisyia |
| P13 Apply for leave or MC | `src/pages/staff/P13-apply-leave.js` | Nur Rihhadatul Aisy |
| P14 My requests | `src/pages/staff/P14-my-requests.js` | Nur Rihhadatul Aisy (swap reply part: Alya) |
| P15 Relief requests | `src/pages/staff/P15-relief-requests.js` | Nur Izyani Najihah |

## Shared code (ask the group before changing)

| File | What it gives you |
|---|---|
| `src/services/collections.js` | Collection names, shift codes `O`/`C`, leave types, statuses |
| `src/services/notify.js` | `sendNotification(staffIds, message, link)`: call it after every decision |
| `src/services/ui.js` | `esc()` for any typed-in text, `chip()`, `pageHeader()`, `toast()`, loading/empty/error states |
| `src/services/dates.js` | `mondayOf()`, `weekDates()`, `shortDate()`, `toISO()` |
| `src/services/session.js` | `getProfile()`, `isManager()` |
| `src/router.js` | All page URLs and who may open them |
| `src/styles/main.css` | Shared look. Put page-only styles in your own file |
| `firestore.rules` | Who may read and write each collection |

Data model: `docs/DATA-MODEL.md`.

## Branch rules

1. Never push to `master`. It must always run.
2. One branch per page: `feature/p13-apply-leave`, `feature/p06-emergency-cover`.
3. Every day before you start:
   ```bash
   git checkout master
   git pull
   git checkout feature/p13-apply-leave
   git merge master
   ```
4. Finished? Push your branch and open a **pull request** into `master`. One other member tests it and approves before merging.
5. Need a change in shared code? Say so in the group chat first, then do it in its own small pull request.

## Not part of this system

Clock-in and clock-out, overtime, leave balances and payroll stay in emplX. This app cannot connect to emplX;
it uses the same staff IDs so staff recognise them (an assumption stated in the report).
