/** Clock and calendar helpers for synthetic schedules (UTC dates, minutes since midnight). */

/** 330 → "05:30"; wraps past midnight. */
export function hhmm(minutes) {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** "05:30" → 330. */
export function minutesOf(text) {
  const [h, m] = String(text).split(':').map(Number);
  return h * 60 + m;
}

/** Round to a step, e.g. roundTo(347, 15) → 345. */
export const roundTo = (minutes, step) => Math.round(minutes / step) * step;

/** ISO dates (YYYY-MM-DD) of weekdays from start to end inclusive. */
export function weekdays(start, end) {
  const out = [];
  for (
    let d = new Date(`${start}T00:00:00Z`);
    d <= new Date(`${end}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** Add days to an ISO date. */
export function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Is minute-of-day `t` inside [from, to), handling ranges that cross midnight? */
export function inSpan(t, from, to) {
  return from <= to ? t >= from && t < to : t >= from || t < to;
}
