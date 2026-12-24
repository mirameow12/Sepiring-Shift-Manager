// UC03 Check schedule conflicts.
// Shared: P03 shows the result, P02 (Izyani) counts it on the dashboard.
import { shortDate } from './dates.js';
import { SHIFTS } from './collections.js';

// Leave days for one week: { 'SEP-0106_2026-12-10': 'AL', ... }
export function leaveDaysInWeek(approvedLeaves, dates) {
  const inWeek = new Set(dates);
  const map = {};
  for (const l of approvedLeaves) {
    for (const date of dates) {
      if (inWeek.has(date) && date >= l.startDate && date <= l.endDate) map[`${l.staffId}_${date}`] = l.type;
    }
  }
  return map;
}

// How many people work each shift each day: { '2026-12-07': { O: 3, C: 3 }, ... }
export function countShifts(assignments, dates) {
  const counts = Object.fromEntries(dates.map((d) => [d, { O: 0, C: 0 }]));
  for (const a of assignments) if (counts[a.date] && counts[a.date][a.shiftType] !== undefined) counts[a.date][a.shiftType]++;
  return counts;
}

// Returns a list of problems:
//   { kind: 'Leave clash', cls: 'err', text, staffId, date }
//   { kind: 'Short-staffed', cls: 'warn', text, date, shiftType }
// staffNames: { 'SEP-0104': 'Aina Sofea' }, minStaff: { O: 3, C: 3 }
export function checkConflicts({ dates, assignments, leaveDays, staffNames, minStaff }) {
  const problems = [];
  for (const a of assignments) {
    const leave = leaveDays[`${a.staffId}_${a.date}`];
    if (leave) {
      problems.push({
        kind: 'Leave clash', cls: 'err', staffId: a.staffId, date: a.date,
        text: `${staffNames[a.staffId] || a.staffId} is on approved ${leave} on ${shortDate(a.date)} but is rostered for ${SHIFTS[a.shiftType].label}.`,
      });
    }
  }
  const counts = countShifts(assignments.filter((a) => !leaveDays[`${a.staffId}_${a.date}`]), dates);
  for (const date of dates) {
    for (const code of ['O', 'C']) {
      const need = minStaff[code] ?? 3;
      if (counts[date][code] < need) {
        problems.push({
          kind: 'Short-staffed', cls: 'warn', date, shiftType: code,
          text: `${shortDate(date)} ${SHIFTS[code].label} has ${counts[date][code]} of ${need} staff.`,
        });
      }
    }
  }
  return problems;
}
