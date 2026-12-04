import { normaliseLots } from '../ingest/normalise.js';
import { parseCsv } from '../ingest/parseCsv.js';
import { Lot } from '../models/Lot.js';
import { notFound, validationError } from '../errors.js';
import { assertEditable, recordEvent } from './auditService.js';

const POOL_KEYS = ['total', 'accessible', 'visitor', 'reserved'];
const cell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Lots back to lots.csv text, so edits and applications-only uploads reuse upload validation. */
export function lotsToCsv(lots) {
  const blocks = [...new Set(lots.flatMap((l) => Object.keys(l.distances ?? {})))].sort();
  const headers = [
    'lot_id',
    'name',
    'block',
    ...POOL_KEYS.map((k) => `car_${k}`),
    ...POOL_KEYS.map((k) => `bike_${k}`),
    ...blocks.map((b) => `dist_${b}`),
    'past_peak_count',
  ];
  const rows = lots.map((l) =>
    [
      l.lotId,
      l.name,
      l.block,
      ...POOL_KEYS.map((k) => l.car[k]),
      ...POOL_KEYS.map((k) => l.bike[k]),
      ...blocks.map((b) => l.distances?.[b] ?? ''),
      l.pastPeakCount ?? '',
    ]
      .map(cell)
      .join(','),
  );
  return `${headers.join(',')}\n${rows.join('\n')}\n`;
}

const generalCap = (p) => p.total - p.accessible - p.visitor - p.reserved;
const toDto = (l) => ({
  lotId: l.lotId,
  name: l.name,
  block: l.block,
  car: { ...l.car, general: generalCap(l.car) },
  bike: { ...l.bike, general: generalCap(l.bike) },
  distances: l.distances ?? {},
  pastPeakCount: l.pastPeakCount ?? null,
});

/** E10-S4: the term's lots with general capacity per pool. */
export async function listLots(term) {
  const lots = await Lot.find({ termId: term._id }).sort({ lotId: 1 }).lean();
  return { items: lots.map(toDto), lotsChangedAt: term.lotsChangedAt ?? null };
}

/**
 * E10-S4: edit one lot with the same rules as the upload (whole numbers, accessible + visitor
 * + reserved within the total). Audited; an existing proposal becomes stale until re-run.
 */
export async function updateLot(term, lotId, changes) {
  assertEditable(term);
  const lots = await Lot.find({ termId: term._id }).sort({ lotId: 1 }).lean();
  const current = lots.find((l) => l.lotId === lotId);
  if (!current) throw notFound('Lot not found.');
  const next = {
    ...current,
    name: changes.name ?? current.name,
    block: (changes.block ?? current.block).toUpperCase(),
    car: { ...current.car, ...changes.car },
    bike: { ...current.bike, ...changes.bike },
    distances: { ...current.distances, ...changes.distances },
  };
  const { errors } = normaliseLots(
    parseCsv(lotsToCsv(lots.map((l) => (l.lotId === lotId ? next : l)))),
  );
  if (errors.length) {
    throw validationError(
      errors.map((e) => e.message).join(' '),
      errors.map(({ field, message }) => ({ field, message })),
    );
  }
  const set = {
    name: next.name,
    block: next.block,
    car: next.car,
    bike: next.bike,
    distances: next.distances,
  };
  await Lot.updateOne({ termId: term._id, lotId }, { $set: set });
  term.lotsChangedAt = new Date();
  await term.save();
  await recordEvent(term, 'lot:update', {
    lotId,
    before: toDto(current),
    after: toDto(next),
    note: changes.note ?? '',
  });
  return toDto(next);
}
