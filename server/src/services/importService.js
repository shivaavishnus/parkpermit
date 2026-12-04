import { parseCsv } from '../ingest/parseCsv.js';
import { Term } from '../models/Term.js';
import { Lot } from '../models/Lot.js';
import { AccessibilityRecord, ImportRun, OccupancyReading } from '../models/History.js';

/**
 * E10-S6: imports for data the app does not produce itself — gate counts from the counting
 * system and accessibility permit records from the accessibility office. Every run is logged
 * as an ImportRun for the Data sources page. Rows are validated one by one: good rows are
 * stored, bad rows are reported with their row number and never stored.
 */

export const COUNT_INCLUDES = 'permit holders, visitors and contractors';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_PROBLEMS = 50;

/** Only these accessibility fields are ever stored; anything else is dropped and reported. */
export const ACCESSIBILITY_COLUMNS = Object.freeze([
  'record_id',
  'applicant_id',
  'permit_type',
  'valid_from',
  'valid_until',
  'issued_by',
]);
const GATE_COLUMNS = ['date', 'lot_id', 'vehicle', 'hour', 'observed_count'];

const isoDay = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

async function logRun(source, via, { rowsRead, stored, problems, droppedColumns = [] }) {
  const run = await ImportRun.create({
    source,
    via,
    at: new Date(),
    rowsRead,
    stored,
    rejected: problems.length,
    problems: problems.slice(0, MAX_PROBLEMS),
    droppedColumns,
  });
  return toRunDto(run.toObject());
}

export const toRunDto = (r) => ({
  id: r._id,
  source: r.source,
  via: r.via,
  at: r.at,
  rowsRead: r.rowsRead,
  stored: r.stored,
  rejected: r.rejected,
  problems: r.problems ?? [],
  droppedColumns: r.droppedColumns ?? [],
});

/** Terms with dates, newest first, each with its lot ids, for matching readings by date. */
async function termsByDate() {
  const terms = await Term.find({ startsOn: { $ne: null }, endsOn: { $ne: null } })
    .sort({ startsOn: -1 })
    .lean();
  const lots = await Lot.find(
    { termId: { $in: terms.map((t) => t._id) } },
    { termId: 1, lotId: 1 },
  ).lean();
  return terms.map((t) => ({
    id: t._id,
    from: isoDay(t.startsOn),
    to: isoDay(t.endsOn),
    lotIds: new Set(lots.filter((l) => String(l.termId) === String(t._id)).map((l) => l.lotId)),
  }));
}

/**
 * Gate counts: `{ date, lot_id, vehicle, hour, observed_count[, counter, count_includes] }`.
 * Each reading is matched to the term whose dates cover it and must name one of its lots.
 * Upserts by term, lot, vehicle, date and hour, so re-sending a day replaces it.
 */
export async function importGateCounts(rows, { via = 'admin' } = {}) {
  const terms = await termsByDate();
  const problems = [];
  const ops = [];
  rows.forEach((r, i) => {
    const row = i + 2;
    const bad = (message) => problems.push({ row, message });
    const date = String(r.date ?? '').trim();
    const lotId = String(r.lot_id ?? '')
      .trim()
      .toUpperCase();
    const vehicle = String(r.vehicle ?? '')
      .trim()
      .toLowerCase();
    const hour = Number(r.hour);
    const count = Number(r.observed_count);
    if (!DATE.test(date)) return bad('date must be YYYY-MM-DD.');
    if (!['car', 'bike'].includes(vehicle)) return bad('vehicle must be car or bike.');
    if (!Number.isInteger(hour) || hour < 0 || hour > 23) return bad('hour must be 0–23.');
    if (!Number.isInteger(count) || count < 0) return bad('observed_count must be a whole number.');
    const term = terms.find((t) => t.from <= date && date <= t.to);
    if (!term) return bad(`No term covers ${date}.`);
    if (!term.lotIds.has(lotId)) return bad(`Unknown lot ${lotId || '(blank)'} for that term.`);
    const key = { termId: term.id, lotId, vehicle, date, hour };
    ops.push({
      updateOne: {
        filter: key,
        update: {
          $set: {
            ...key,
            observedCount: count,
            counter: String(r.counter ?? '').trim() || 'gate',
            // The counters cannot tell permit holders apart, so the label is always kept.
            countIncludes: String(r.count_includes ?? '').trim() || COUNT_INCLUDES,
          },
        },
        upsert: true,
      },
    });
  });
  if (ops.length) await OccupancyReading.bulkWrite(ops, { ordered: false });
  return logRun('gate-counts', via, { rowsRead: rows.length, stored: ops.length, problems });
}

export async function importGateCountsCsv(csv, options) {
  const parsed = parseCsv(csv);
  const missing = GATE_COLUMNS.filter((c) => !parsed.headers.includes(c));
  if (missing.length) {
    return logRun('gate-counts', options?.via ?? 'admin', {
      rowsRead: parsed.rows.length,
      stored: 0,
      problems: [{ row: 1, message: `Missing columns: ${missing.join(', ')}` }],
    });
  }
  return importGateCounts(parsed.rows, options);
}

/**
 * Accessibility permit records. Only ACCESSIBILITY_COLUMNS are read; every other column
 * (for example anything medical) is dropped before validation and named in the run.
 */
export async function importAccessibilityCsv(csv, { via = 'admin' } = {}) {
  const parsed = parseCsv(csv);
  const droppedColumns = parsed.headers.filter((h) => !ACCESSIBILITY_COLUMNS.includes(h));
  const missing = ACCESSIBILITY_COLUMNS.filter((c) => !parsed.headers.includes(c));
  if (missing.length) {
    return logRun('accessibility-records', via, {
      rowsRead: parsed.rows.length,
      stored: 0,
      problems: [{ row: 1, message: `Missing columns: ${missing.join(', ')}` }],
      droppedColumns,
    });
  }
  const problems = [];
  const ops = [];
  parsed.rows.forEach((r, i) => {
    const row = i + 2;
    const bad = (message) => problems.push({ row, message });
    const rec = Object.fromEntries(
      ACCESSIBILITY_COLUMNS.map((c) => [c, String(r[c] ?? '').trim()]),
    );
    if (!rec.record_id) return bad('record_id is required.');
    if (!/^APP-\d+$/i.test(rec.applicant_id)) return bad('applicant_id must look like APP-0001.');
    if (!rec.permit_type) return bad('permit_type is required.');
    if (!DATE.test(rec.valid_from) || !DATE.test(rec.valid_until)) {
      return bad('valid_from and valid_until must be YYYY-MM-DD.');
    }
    if (rec.valid_until < rec.valid_from) return bad('valid_until is before valid_from.');
    if (!rec.issued_by) return bad('issued_by is required.');
    ops.push({
      replaceOne: {
        filter: { recordId: rec.record_id },
        replacement: {
          recordId: rec.record_id,
          appId: rec.applicant_id.toUpperCase(),
          permitType: rec.permit_type,
          validFrom: rec.valid_from,
          validUntil: rec.valid_until,
          issuedBy: rec.issued_by,
        },
        upsert: true,
      },
    });
  });
  if (ops.length) await AccessibilityRecord.bulkWrite(ops, { ordered: false });
  return logRun('accessibility-records', via, {
    rowsRead: parsed.rows.length,
    stored: ops.length,
    problems,
    droppedColumns,
  });
}

/** The latest runs per source for the Data sources page. */
export async function listImportRuns({ limit = 20 } = {}) {
  const sources = ['gate-counts', 'accessibility-records'];
  const result = {};
  for (const source of sources) {
    const runs = await ImportRun.find({ source }).sort({ at: -1 }).limit(limit).lean();
    result[source] = runs.map(toRunDto);
  }
  return result;
}
