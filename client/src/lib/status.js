/**
 * Display status for occupancy (docs/UI_DESIGN.md §2, §5.2). Pool and lot status come from
 * the API's `risk` / `over` flags. Per-window tone needs a threshold the API does not send,
 * so RISK_THRESHOLD mirrors `riskThreshold` in server/src/config/allocation.js — display
 * only; the server stays the authority for every rule.
 */
export const RISK_THRESHOLD = 0.9;

/** @typedef {'ok'|'risk'|'over'} StatusKey */

/** @type {Record<StatusKey, { label: string, icon: string }>} */
export const STATUS = {
  ok: { label: 'Within capacity', icon: 'check-circle' },
  risk: { label: 'Near capacity', icon: 'alert-triangle' },
  over: { label: 'Over capacity', icon: 'x-circle' },
};

/** load / capacity; any load against zero capacity is infinitely over. */
export function ratio(load, cap) {
  if (cap > 0) return load / cap;
  return load > 0 ? Infinity : 0;
}

/** @returns {StatusKey} */
export function windowStatus(load, cap) {
  const r = ratio(load, cap);
  if (r > 1) return 'over';
  if (r >= RISK_THRESHOLD) return 'risk';
  return 'ok';
}

/** @returns {StatusKey} */
export function poolStatus(pool) {
  if (pool?.over) return 'over';
  if (pool?.risk) return 'risk';
  return 'ok';
}

const RANK = { ok: 0, risk: 1, over: 2 };

/** Worst status across a lot's car and bike pools. @returns {StatusKey} */
export function lotStatus(lot) {
  const a = poolStatus(lot?.car);
  const b = poolStatus(lot?.bike);
  return RANK[a] >= RANK[b] ? a : b;
}

export const statusRank = (key) => RANK[key];

/** "92%", or "∞%" when capacity is zero. */
export function pctLabel(r) {
  return Number.isFinite(r) ? `${Math.round(r * 100)}%` : '∞%';
}
