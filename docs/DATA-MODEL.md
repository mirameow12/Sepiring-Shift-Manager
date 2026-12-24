# Data model (Firestore)

From the class diagram. Collection names are in `src/services/collections.js`.
Dates are strings `YYYY-MM-DD`; times of events are Firestore timestamps (`serverTimestamp()`).
Shift codes: `O` = Opening 9:00 am – 6:00 pm, `C` = Closing 1:00 pm – 10:00 pm.

| Collection | Document ID | Fields | Used by |
|---|---|---|---|
| `outlets` | `OUTLET-A` | name, location | P06, P15 |
| `shiftTypes` | `O`, `C` | label, start, end, minStaff | P03 conflict check |
| `staff` | staff ID, e.g. `SEP-0104` | name, position, appRole (`manager`/`staff`), outletId, phone, isRostered, status (`Active`/`Deactivated`) | everyone |
| `schedules` | `OUTLET-A_2026-12-07` (outlet + Monday) | outletId, weekStart, status (`Draft`/`Published`), publishedAt, editedAfterPublish (true when the manager changes a published week) | P03, P11 |
| `assignments` | `<scheduleId>_<staffId>_<date>` | scheduleId, outletId, staffId, date, shiftType (`O`/`C`), isCover | P02, P03, P06, P10, P11 |
| `swapRequests` | auto | requesterId, colleagueId, date, requesterShift, colleagueShift, reason, colleagueStatus (`Waiting`/`Agreed`/`Declined`), colleagueRespondedAt, status (`Pending`/`Approved`/`Rejected`), submittedAt, decidedAt, decisionReason | P04, P12, P14 |
| `leaveRequests` | auto | staffId, type (`AL`/`EL`/`MC`), startDate, endDate, reason, slipUrl, status (`Pending`/`Approved`/`Rejected`), submittedAt, decidedAt, decisionReason | P05, P13, P14 |
| `coverRequests` | auto | outletId, date, shiftType, reason, status (`Open`/`Covered`), assignedTo, leaveId, createdAt | P02, P06 |
| `reliefRequests` | auto | coverId, reliefStaffId, status (`Awaiting reply`/`Accepted`/`Declined`), note, sentAt, respondedAt | P06, P15 |
| `notifications` | auto | to (list of staff IDs), message, link, sentAt, readBy (list), deliveryStatus | everyone (via `sendNotification`) |

**Rules to remember**
- A rest day has **no** assignment document.
- Approved leave removes the staff member's assignment on those days and creates a `coverRequests` document for each removed shift.
- Swap approval exchanges the two assignments' `staffId`.
- Staff only see a week whose schedule `status` is `Published`.
