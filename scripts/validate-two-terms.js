#!/usr/bin/env node
/**
 * Validate data/samples/two-terms: integrity across files, campus rules, the brief's known data
 * issues, UAT scenario coverage, and that both terms upload and allocate in the real app.
 *
 *   npm run check:two-terms
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv } from '../.claude/skills/synthetic-data-kit/lib/csv.js';
import { minutesOf } from '../.claude/skills/synthetic-data-kit/lib/time.js';
import {
  covers,
  inRange,
  oneOf,
  references,
  report,
  unique,
} from '../.claude/skills/synthetic-data-kit/lib/integrity.js';
import { allocationConfig } from '../server/src/config/allocation.js';
import { allocate } from '../server/src/engine/index.js';
import { ingest } from '../server/src/ingest/index.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'data/samples/two-terms');
const text = (f) => readFileSync(join(DIR, f), 'utf8');
const csv = (f) => parseCsv(text(f));

const lots = csv('lots.csv');
const rules = JSON.parse(text('campus_rules.json'));
const prev = csv('2026-autumn/applications.csv');
const cur = csv('2027-spring/applications.csv');
const permits = csv('2026-autumn/permits_issued.csv');
const usage = csv('2026-autumn/permit_usage.csv');
const occupancy = csv('2026-autumn/occupancy_hourly.csv');
const waitlist = csv('2026-autumn/waitlist.csv');
const access = csv('accessibility_permits.csv');

const shiftOf = (r) => r.shift.trim().toLowerCase();
const sameAll = (r) => r.pref_1 && r.pref_1 === r.pref_2 && r.pref_2 === r.pref_3;
const allApps = [...prev, ...cur];
const checks = [];

// Keys and references
checks.push(
  unique(prev, 'id', 'Autumn application ids are unique'),
  unique(cur, 'id', 'Spring application ids are unique'),
  unique(permits, 'permit_id'),
  unique(access, 'record_id'),
  unique(waitlist, 'position'),
  references(permits, 'applicant_id', prev, 'id', { name: 'permits → autumn applicants' }),
  references(permits, 'lot_id', lots, 'lot_id', { name: 'permits → lots' }),
  references(usage, 'permit_id', permits, 'permit_id', { name: 'usage → permits' }),
  references(waitlist, 'applicant_id', prev, 'id', { name: 'waitlist → autumn applicants' }),
  references(waitlist, 'requested_lot', lots, 'lot_id', { name: 'waitlist → lots' }),
  references(occupancy, 'lot_id', lots, 'lot_id', { name: 'occupancy → lots' }),
  references(access, 'applicant_id', allApps, 'id', { name: 'accessibility records → applicants' }),
);

// Allowed values and ranges
for (const [label, rows] of [
  ['autumn', prev],
  ['spring', cur],
]) {
  checks.push(
    oneOf(
      rows.map((r) => ({ shift: shiftOf(r) })),
      'shift',
      ['early', 'afternoon', 'night', 'varies'],
      `${label}: shift (normalised) is a known window`,
    ),
    oneOf(rows, 'type', ['staff', 'faculty', 'contractor', 'student'], `${label}: applicant type`),
    oneOf(rows, 'vehicle', ['car', 'bike'], `${label}: vehicle`),
  );
}
checks.push(
  oneOf(permits, 'bay_type', ['general', 'accessible']),
  oneOf(permits, 'status', ['active', 'cancelled']),
  inRange(occupancy, 'hour', 0, 23),
  inRange(occupancy, 'observed_count', 0, 25, 'observed_count within total bays (0–25)'),
  {
    name: 'days_used ≤ term weekdays',
    ok: usage.every(
      (u) => Number(u.days_used) >= 0 && Number(u.days_used) <= Number(u.term_weekdays),
    ),
    detail: '',
  },
);

// Campus rules
const permitsPer = permits.reduce(
  (m, p) => m.set(p.applicant_id, (m.get(p.applicant_id) ?? 0) + 1),
  new Map(),
);
checks.push(
  {
    name: 'rule: one permit per applicant per term',
    ok: [...permitsPer.values()].every((n) => n === rules.permit_limits.per_applicant_per_term),
    detail: `${permitsPer.size} holders`,
  },
  {
    name: 'rule: accessible bays only for accessibility permit holders',
    ok: permits
      .filter((p) => p.bay_type === 'accessible')
      .every((p) => prev.find((a) => a.id === p.applicant_id)?.accessibility_permit === 'yes'),
    detail: `${permits.filter((p) => p.bay_type === 'accessible').length} accessible permits`,
  },
  {
    name: 'rule: no permit for applicants marked not on campus at allocation',
    ok: permits.every((p) => prev.find((a) => a.id === p.applicant_id)?.active_on_campus === 'yes'),
    detail: '',
  },
  {
    name: 'every accessibility "yes" has a record valid at the start of that term',
    ok: [...prev.map((a) => [a, '2026-09-01']), ...cur.map((a) => [a, '2027-03-01'])]
      .filter(([a]) => a.accessibility_permit === 'yes')
      .every(([a, d]) =>
        access.some((r) => r.applicant_id === a.id && r.valid_from <= d && r.valid_until >= d),
      ),
    detail: `${new Set(allApps.filter((a) => a.accessibility_permit === 'yes').map((a) => a.id)).size} holders`,
  },
  {
    name: 'arrival/departure fall inside the stated shift window',
    ok: allApps
      .filter((a) => shiftOf(a) !== 'varies')
      .every((a) => {
        const [lo, hi] = allocationConfig.windowHours[shiftOf(a)].split('-').map(minutesOf);
        const inWin = (t) => (lo < hi ? t >= lo && t <= hi : t >= lo || t <= hi);
        return inWin(minutesOf(a.arrival_time)) && inWin(minutesOf(a.departure_time));
      }),
    detail: '',
  },
);

// Known data issues from the brief (must be present)
const prevHolders = new Set(
  permits.filter((p) => p.status === 'active').map((p) => p.applicant_id),
);
checks.push(
  covers(
    'issue: hours given only as "varies"',
    cur.filter((a) => a.arrival_time === 'varies').length,
  ),
  covers(
    'issue: messy "varies" spelling (case/spaces)',
    allApps.filter((a) => a.shift !== shiftOf(a)).length,
  ),
  covers('issue: same lot for every choice', cur.filter(sameAll).length),
  covers(
    'issue: active permit held by someone no longer on campus',
    cur.filter((a) => a.active_on_campus === 'no' && prevHolders.has(a.id)).length,
  ),
  covers(
    'issue: occupancy counts include visitors and contractors',
    occupancy.filter((o) => /visitors and contractors/.test(o.count_includes)).length,
    occupancy.length,
  ),
  covers('previous-term waitlist present', waitlist.length, 5),
  covers('past permit use recorded for every permit', usage.length, permits.length),
);

// Both terms upload and allocate in the real app; Spring covers the UAT scenarios
const run = (apps) => {
  const data = ingest({ applicationsCsv: text(apps), lotsCsv: text('lots.csv') });
  return {
    data,
    result: data.errors.length
      ? null
      : allocate({ lots: data.lots, applicants: data.applicants, config: allocationConfig }),
  };
};
const autumn = run('2026-autumn/applications.csv');
const spring = run('2027-spring/applications.csv');
checks.push(
  {
    name: 'Autumn uploads with no blocking errors',
    ok: autumn.data.errors.length === 0,
    detail: `${autumn.data.applicants.length} applicants`,
  },
  {
    name: 'Spring uploads with no blocking errors',
    ok: spring.data.errors.length === 0,
    detail: `${spring.data.applicants.length} applicants`,
  },
);
if (spring.result) {
  const occ = spring.result.occupancy;
  const pools = Object.values(occ).flatMap((o) => [o.car, o.bike]);
  const s = spring.result.summary;
  checks.push(
    covers(
      'UAT-1: a lot pool with fewer applicants than spaces (peak < 90%)',
      pools.filter((p) => p.peakPct < 0.9 && p.permits > 0).length,
    ),
    covers(
      'UAT-2: more first-choice applicants than spaces (suggested or unplaced)',
      s.suggested + s.unplaced,
    ),
    covers(
      'UAT-3: night shift sharing bays with day staff',
      pools.filter((p) => p.shared && p.load.night > 0).length,
    ),
    covers('UAT-4: accessibility permit holders', s.accessibility.holders),
    covers(
      'UAT-5: hours listed as varies',
      spring.data.applicants.filter((a) => a.shift === 'varies').length,
    ),
    covers('UAT-6: not on campus', s.excluded),
    covers(
      'UAT-7: same lot for every choice',
      spring.data.applicants.filter((a) => a.dataFlags.includes('SAME_LOT_ALL_CHOICES')).length,
    ),
    {
      name: 'accessibility confirmed in Spring allocation',
      ok: s.accessibility.ok || s.accessibility.pending > 0,
      detail: `${s.accessibility.inAccessibleBay}/${s.accessibility.holders} placed, ${s.accessibility.pending} pending`,
    },
  );
  console.log(
    `Spring 2027 allocation: ${s.placed} placed, ${s.suggested} suggested, ${s.unplaced} unplaced, ${s.excluded} excluded; ` +
      `${Math.round(s.inChoicePct * 100)}% in a chosen lot; open decisions ${s.openDecisions}\n`,
  );
}

process.exit(report('Two-term synthetic dataset (data/samples/two-terms)', checks) ? 1 : 0);
