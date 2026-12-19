// One place for every Firestore collection name, so nobody spells them differently.
// Field lists are in docs/DATA-MODEL.md (from the class diagram).
export const COL = {
  outlets: 'outlets',
  shiftTypes: 'shiftTypes',
  staff: 'staff',
  schedules: 'schedules',
  assignments: 'assignments',
  swapRequests: 'swapRequests',
  leaveRequests: 'leaveRequests',
  coverRequests: 'coverRequests',
  reliefRequests: 'reliefRequests',
  notifications: 'notifications',
};

// Shift codes used everywhere: assignments, swap requests, cover requests.
export const SHIFTS = {
  O: { label: 'Opening', start: '09:00', end: '18:00', time: '9:00 am – 6:00 pm' },
  C: { label: 'Closing', start: '13:00', end: '22:00', time: '1:00 pm – 10:00 pm' },
};

export const LEAVE_TYPES = { AL: 'Annual leave', EL: 'Emergency leave', MC: 'Medical leave (MC)' };

// Request statuses, shared by swap, leave, cover and relief requests.
export const STATUS = {
  pending: 'Pending',
  waitingColleague: 'Waiting for colleague',
  withManager: 'With manager',
  approved: 'Approved',
  rejected: 'Rejected',
  declined: 'Declined',
  open: 'Open',
  covered: 'Covered',
  awaiting: 'Awaiting reply',
  accepted: 'Accepted',
};
