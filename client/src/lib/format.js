/** Shared display helpers for history views. */
export const pct = (v) => (v == null || !Number.isFinite(v) ? '—' : `${Math.round(v * 100)}%`);
export const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '—');

/** API state words (within / near / over) → the app's status keys for StatusBadge. */
export const STATE_TO_STATUS = { within: 'ok', near: 'risk', over: 'over' };
