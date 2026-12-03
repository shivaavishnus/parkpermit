/**
 * Two-term synthetic dataset (SYNTHETIC ONLY): everything the brief lists as available data.
 *
 *   data/samples/two-terms/
 *     campus_rules.json            priority, shift windows, oversell and permit limits
 *     lots.csv                     capacity, distances, accessible / visitor / reserved bays
 *     accessibility_permits.csv    permit records, no medical details
 *     2026-autumn/                 previous term (already allocated by the real engine)
 *       applications.csv           incl. typical arrival and departure times
 *       lots.csv                   same lots, for upload
 *       permits_issued.csv         who got which lot and bay type
 *       permit_usage.csv           days used and typical entry/exit per permit
 *       occupancy_hourly.csv       gate counts by hour (include visitors and contractors)
 *       waitlist.csv               applicants left without a permit
 *     2027-spring/                 current term, ready to upload and allocate
 *       applications.csv, lots.csv
 *
 * Known data issues are injected on purpose: hours given as "varies", the same lot for every
 * choice, permits held by people who have left campus, and occupancy counts that include
 * visitors and contractors. Deterministic: same seed → identical files.
 */
import { createRng } from '../../.claude/skills/synthetic-data-kit/lib/rng.js';
import {
  addDays,
  hhmm,
  inSpan,
  roundTo,
  weekdays,
} from '../../.claude/skills/synthetic-data-kit/lib/time.js';
import { toCsv } from '../../.claude/skills/synthetic-data-kit/lib/csv.js';
import { allocationConfig } from '../../server/src/config/allocation.js';
import { allocate } from '../../server/src/engine/index.js';
import { ingest } from '../../server/src/ingest/index.js';
import { BLOCKS, buildLots } from './lots.js';
import { nameFor } from './names.js';

export const TERMS = {
  previous: { id: '2026-autumn', name: 'Autumn 2026', start: '2026-09-01', end: '2027-02-26' },
  current: { id: '2027-spring', name: 'Spring 2027', start: '2027-03-01', end: '2027-08-31' },
};

export const APPLICATION_COLUMNS = [
  'id',
  'name',
  'type',
  'home_block',
  'vehicle',
  'shift',
  'arrival_time',
  'departure_time',
  'pref_1',
  'pref_2',
  'pref_3',
  'accessibility_permit',
  'active_on_campus',
];

const WINDOW_SPANS = { early: [300, 780], afternoon: [780, 1260], night: [1260, 300] };

/** Typical hours by working pattern; "day" crosses two shift windows, so it is recorded as varies. */
function hoursFor(r, pattern) {
  const t = (mean, sd, lo, hi) => roundTo(r.normal(mean, sd, lo, hi), 15);
  switch (pattern) {
    case 'early':
      return [t(390, 35, 300, 480), t(735, 20, 690, 780)];
    case 'afternoon':
      return [t(840, 30, 780, 960), t(1215, 20, 1170, 1260)];
    case 'night':
      return [t(1305, 20, 1260, 1350), t(270, 20, 210, 300)];
    case 'day':
      return [t(510, 20, 450, 570), t(1020, 30, 960, 1110)];
    default:
      return null; // "varies": no typical hours given
  }
}

function prefsFor(r, home) {
  const first = r.chance(0.45) ? 'A' : home;
  if (r.chance(0.025)) return [first, first, first]; // known issue: same lot every choice
  const byDistance = BLOCKS.filter((b) => b !== first).sort(
    (x, y) =>
      Math.abs(x.charCodeAt(0) - home.charCodeAt(0)) -
      Math.abs(y.charCodeAt(0) - home.charCodeAt(0)),
  );
  return [first, byDistance[0], byDistance[1]];
}

function makePerson(r, n) {
  const pattern = r.weighted([
    ['early', 40],
    ['afternoon', 22],
    ['night', 12],
    ['day', 14],
    ['varies', 8],
  ]);
  const home = r.weighted([
    ['A', 30],
    ['B', 25],
    ['C', 20],
    ['D', 15],
    ['E', 10],
  ]);
  return {
    id: `APP-${String(n).padStart(4, '0')}`,
    n,
    type: r.weighted([
      ['staff', 20],
      ['faculty', 25],
      ['contractor', 10],
      ['student', 45],
    ]),
    home,
    vehicle: r.chance(0.75) ? 'car' : 'bike',
    pattern,
    hours: hoursFor(r, pattern),
    prefs: prefsFor(r, home),
    accessibility: r.chance(0.03),
  };
}

function applicationRow(p, { active = true, r }) {
  const shift =
    p.pattern === 'day' || p.pattern === 'varies'
      ? r.weighted([
          ['varies', 8],
          ['Varies', 1],
          ['varies ', 1],
        ]) // messy casing is part of the data
      : p.pattern;
  return {
    id: p.id,
    name: nameFor(p.n),
    type: p.type,
    home_block: p.home,
    vehicle: p.vehicle,
    shift,
    arrival_time: p.hours ? hhmm(p.hours[0]) : 'varies',
    departure_time: p.hours ? hhmm(p.hours[1]) : 'varies',
    pref_1: `LOT-${p.prefs[0]}`,
    pref_2: p.prefs[1] ? `LOT-${p.prefs[1]}` : '',
    pref_3: p.prefs[2] ? `LOT-${p.prefs[2]}` : '',
    accessibility_permit: p.accessibility ? 'yes' : 'no',
    active_on_campus: active ? 'yes' : 'no',
  };
}

/** Run the real engine over a term's CSVs (same rules the app applies). */
function runEngine(applicationsCsv, lotsCsv) {
  const data = ingest({ applicationsCsv, lotsCsv });
  if (data.errors.length)
    throw new Error(`Generated data failed ingest: ${JSON.stringify(data.errors[0])}`);
  return allocate({ lots: data.lots, applicants: data.applicants, config: allocationConfig });
}

/** The hours a person is on site on a given day (varies → a random window that day). */
function spanOn(r, p) {
  if (p.hours) return p.hours;
  const w = r.pick(Object.keys(WINDOW_SPANS));
  return WINDOW_SPANS[w];
}

function campusRules() {
  const c = allocationConfig;
  return {
    source:
      'Synthetic campus parking rules for ParkPermit (mirrors server/src/config/allocation.js).',
    term_length_months: 6,
    priority: {
      order: Object.entries(c.typeRank)
        .sort(([, a], [, b]) => a - b)
        .map(([type]) => type),
      accessibility_first: true,
      tie_breakers: ['distance from lot to home block (shorter first)', 'application id'],
      allocation_rounds:
        'all first choices, then second, then third; then nearest lot with space (suggested, needs a decision)',
    },
    shift_windows: c.windowHours,
    varies: 'counted in all three windows (full day)',
    oversell: {
      rule: 'general bays may be shared by non-overlapping shifts; expected peak per window must be <= 100% of general capacity',
      risk_threshold: c.riskThreshold,
      over_capacity_requires: 'an administrator override reason',
    },
    capacity: {
      general_capacity: 'total - accessible - visitor - reserved, per lot and vehicle (lots.csv)',
      reserved_bays: 'held for special staff (dean, VP), assigned outside this tool',
      visitor_bays: 'not allocated to permit holders',
    },
    accessibility: {
      bays: 'accessibility permit holders only, one holder per bay',
      never: ['shift-shared', 'oversold', 'reassigned to non-holders'],
      record_use: 'only to choose an accessible bay; no medical details are held',
    },
    permit_limits: {
      per_applicant_per_term: 1,
      vehicles_per_permit: 1,
      max_lot_choices: c.maxChoices,
      inactive_applicants: 'not allocated (no longer on campus)',
    },
    waitlist: {
      kept_from_previous_term: true,
      use: 'context for the administrator; it does not change the priority order',
    },
    past_occupancy:
      'gate counts include visitors and contractors; context only, never used in capacity',
  };
}

/**
 * Build every file of the dataset in memory.
 * @returns {Record<string, string>} relative path → file content
 */
export function buildTwoTerms({ seed = 2026, previousSize = 240, newApplicants = 70 } = {}) {
  const root = createRng(seed);
  const lots = buildLots();
  const lotsCsv = toCsv(lots);
  const files = {
    'lots.csv': lotsCsv,
    'campus_rules.json': JSON.stringify(campusRules(), null, 2) + '\n',
  };

  // ---------- Previous term: applications → engine → permits, usage, occupancy, waitlist ----------
  const pr = root.fork('previous');
  const people = Array.from({ length: previousSize }, (_, i) => makePerson(pr, i + 1));
  const prevRows = people.map((p) => applicationRow(p, { active: !pr.chance(0.02), r: pr }));
  const prevCsv = toCsv(prevRows, APPLICATION_COLUMNS);
  const result = runEngine(prevCsv, lotsCsv);
  const byId = new Map(people.map((p) => [p.id, p]));

  const term = TERMS.previous;
  const dr = root.fork('decisions');
  const permits = [];
  const waitlist = [];
  for (const pl of result.placements) {
    const p = byId.get(pl.appId);
    const declined = pl.status === 'suggested' && dr.chance(0.4);
    if (pl.status === 'placed' || (pl.status === 'suggested' && !declined)) {
      permits.push({ p, lotId: pl.lotId, bayType: pl.bayType });
    } else if (pl.status === 'unplaced' || declined) {
      waitlist.push({
        p,
        lotId: `LOT-${p.prefs[0]}`,
        reason: declined ? 'declined suggested lot' : 'no space in chosen lots',
      });
    }
  }

  // Some permit holders leave campus mid-term; their permits stay "active" (known data issue).
  const lr = root.fork('leavers');
  const leavers = new Set(permits.filter(() => lr.chance(0.06)).map((x) => x.p.id));

  const termDays = weekdays(term.start, term.end);
  const permitRows = permits.map((x, i) => ({
    permit_id: `PMT-${term.id}-${String(i + 1).padStart(4, '0')}`,
    applicant_id: x.p.id,
    lot_id: x.lotId,
    vehicle: x.p.vehicle,
    bay_type: x.bayType,
    valid_from: term.start,
    valid_to: term.end,
    status: lr.chance(0.03) ? 'cancelled' : 'active',
  }));
  files[`${term.id}/permits_issued.csv`] = toCsv(permitRows);

  const ur = root.fork('usage');
  const usage = permitRows.map((row, i) => {
    const p = permits[i].p;
    const left = leavers.has(p.id);
    const share =
      row.status === 'cancelled'
        ? ur.normal(0.1, 0.05, 0, 0.3)
        : left
          ? ur.normal(0.3, 0.08, 0.1, 0.45)
          : ur.chance(0.08)
            ? ur.normal(0.1, 0.05, 0, 0.25)
            : ur.normal(0.78, 0.12, 0.4, 0.98);
    const span = p.hours;
    return {
      permit_id: row.permit_id,
      applicant_id: p.id,
      lot_id: row.lot_id,
      term_weekdays: termDays.length,
      days_used: Math.round(share * termDays.length),
      typical_entry: span ? hhmm(roundTo(span[0] + ur.normal(0, 15), 5)) : 'varies',
      typical_exit: span ? hhmm(roundTo(span[1] + ur.normal(0, 15), 5)) : 'varies',
      last_seen: left ? addDays(term.start, ur.int(70, 110)) : addDays(term.end, -ur.int(0, 6)),
      share,
    };
  });
  files[`${term.id}/permit_usage.csv`] = toCsv(
    usage.map(({ share: _s, ...u }) => u),
    [
      'permit_id',
      'applicant_id',
      'lot_id',
      'term_weekdays',
      'days_used',
      'typical_entry',
      'typical_exit',
      'last_seen',
    ],
  );

  // Hourly gate counts on sampled weekdays: permit holders on site + visitors + contractors.
  const or = root.fork('occupancy');
  const sampleDays = termDays.filter((_, i) => i % 10 === 3).slice(0, 10);
  const occupancy = [];
  for (const date of sampleDays) {
    const present = permits.map((x, i) => {
      const u = usage[i];
      const gone = date > u.last_seen;
      return !gone && permitRows[i].status === 'active' && or.chance(u.share)
        ? { x, span: spanOn(or, x.p) }
        : null;
    });
    for (const lot of lots) {
      for (const vehicle of ['car', 'bike']) {
        const total = Number(lot[`${vehicle}_total`]);
        for (let hour = 0; hour < 24; hour++) {
          const t = hour * 60 + 30;
          const holders = present.filter(
            (s) =>
              s &&
              s.x.lotId === lot.lot_id &&
              s.x.p.vehicle === vehicle &&
              inSpan(t, s.span[0], s.span[1]),
          ).length;
          const daytime = hour >= 9 && hour < 17;
          const visitors =
            vehicle === 'car'
              ? daytime
                ? or.int(1, 6)
                : or.int(0, 1)
              : daytime
                ? or.int(0, 2)
                : 0;
          const contractors = vehicle === 'car' && hour >= 7 && hour < 16 ? or.int(0, 3) : 0;
          occupancy.push({
            date,
            lot_id: lot.lot_id,
            vehicle,
            hour,
            observed_count: Math.min(total, holders + visitors + contractors),
            counter: 'gate',
            count_includes: 'permit holders, visitors and contractors',
          });
        }
      }
    }
  }
  files[`${term.id}/occupancy_hourly.csv`] = toCsv(occupancy);

  const wr = root.fork('waitlist');
  const rank = allocationConfig.typeRank;
  const waitRows = waitlist
    .map((w) => ({ ...w, added_on: addDays(term.start, wr.int(-20, 25)) }))
    .sort(
      (a, b) =>
        rank[a.p.type] - rank[b.p.type] ||
        a.added_on.localeCompare(b.added_on) ||
        a.p.id.localeCompare(b.p.id),
    )
    .map((w, i) => ({
      position: i + 1,
      applicant_id: w.p.id,
      requested_lot: w.lotId,
      vehicle: w.p.vehicle,
      added_on: w.added_on,
      reason: w.reason,
      status_at_term_end: wr.weighted([
        ['still_waiting', 70],
        ['withdrew', 18],
        ['left_campus', 12],
      ]),
    }));
  files[`${term.id}/waitlist.csv`] = toCsv(waitRows);
  files[`${term.id}/applications.csv`] = prevCsv;
  files[`${term.id}/lots.csv`] = lotsCsv;

  // ---------- Current term: returning, departed (still holding permits) and new applicants ----------
  const cr = root.fork('current');
  const gone = new Set(
    waitRows.filter((w) => w.status_at_term_end !== 'still_waiting').map((w) => w.applicant_id),
  );
  const current = [];
  for (const [i, row] of prevRows.entries()) {
    const p = people[i];
    if (gone.has(p.id) || row.active_on_campus === 'no') continue;
    if (leavers.has(p.id)) {
      current.push(applicationRow(p, { active: false, r: cr })); // renewal row for someone who left
      continue;
    }
    if (cr.chance(0.12)) continue; // did not reapply
    if (cr.chance(0.1)) p.hours = hoursFor(cr, p.pattern); // hours drift a little between terms
    current.push(applicationRow(p, { active: true, r: cr }));
  }
  for (let k = 1; k <= newApplicants; k++) {
    current.push(applicationRow(makePerson(cr, previousSize + k), { active: true, r: cr }));
  }
  files[`${TERMS.current.id}/applications.csv`] = toCsv(current, APPLICATION_COLUMNS);
  files[`${TERMS.current.id}/lots.csv`] = lotsCsv;

  // ---------- Accessibility permit records (no medical details) ----------
  const ar = root.fork('accessibility');
  const holders = [
    ...new Map(
      [...prevRows, ...current]
        .filter((r) => r.accessibility_permit === 'yes')
        .map((r) => [r.id, r]),
    ).values(),
  ];
  const records = holders
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((h, i) => {
      const from = addDays(TERMS.previous.start, -ar.int(30, 400));
      return {
        record_id: `ACC-${String(i + 1).padStart(4, '0')}`,
        applicant_id: h.id,
        permit_type: 'accessibility parking',
        valid_from: from,
        valid_until: addDays(TERMS.current.end, ar.int(30, 365)),
        issued_by: 'Campus Accessibility Office',
      };
    });
  files['accessibility_permits.csv'] = toCsv(records, [
    'record_id',
    'applicant_id',
    'permit_type',
    'valid_from',
    'valid_until',
    'issued_by',
  ]);

  return files;
}
