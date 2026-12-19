// Date helpers. Dates are stored in Firestore as 'YYYY-MM-DD' strings (local time).

export function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

// Monday of the week that contains d. Schedules run Monday to Sunday.
export function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // Monday = 0
  return addDays(x, -dow);
}

export function weekDates(monday) {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 'Tue 8 Dec'
export function shortDate(d) {
  const x = typeof d === 'string' ? fromISO(d) : d;
  return `${DAYS[x.getDay()]} ${x.getDate()} ${MONTHS[x.getMonth()]}`;
}

// 'Mon 7 – Sun 13 Dec 2026'
export function weekLabel(monday) {
  const sun = addDays(monday, 6);
  return `${shortDate(monday)} – ${shortDate(sun)} ${sun.getFullYear()}`;
}

// 'Today, 1:52 pm' or 'Tue 8 Dec, 1:52 pm' from a Firestore Timestamp or Date
export function timeLabel(ts) {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : ts;
  let h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, '0');
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  const day = toISO(d) === toISO(new Date()) ? 'Today' : shortDate(d);
  return `${day}, ${h}:${m} ${ap}`;
}
