/**
 * Display labels shared across screens. Shift hours mirror `windowHours` in
 * server/src/config/allocation.js (display only).
 */
export const WINDOWS = [
  { key: 'early', name: 'Early', hours: '05–13', long: 'Early (05:00–13:00)' },
  { key: 'afternoon', name: 'Afternoon', hours: '13–21', long: 'Afternoon (13:00–21:00)' },
  { key: 'night', name: 'Night', hours: '21–05', long: 'Night (21:00–05:00)' },
];

export const STATUS_LABELS = {
  placed: 'Placed',
  suggested: 'Suggested',
  unplaced: 'Unplaced',
  excluded: 'Excluded',
  waitlisted: 'Waitlisted',
};

export const TYPE_LABELS = {
  staff: 'Staff',
  faculty: 'Faculty',
  contractor: 'Contractor',
  student: 'Student',
};

export const SHIFT_LABELS = {
  early: 'Early 05–13',
  afternoon: 'Afternoon 13–21',
  night: 'Night 21–05',
  varies: 'Varies (full day)',
};

export function ordinal(n) {
  if (n == null) return '—';
  return { 1: '1st', 2: '2nd', 3: '3rd' }[n] ?? `${n}th`;
}

export function capitalise(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
