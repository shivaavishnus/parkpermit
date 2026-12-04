#!/usr/bin/env node
/**
 * Loads the synthetic two-term dataset (data/samples/two-terms) into MongoDB through the same
 * services the admin uses, so every record obeys the app's rules and leaves an audit trail:
 *
 *   Autumn 2026 (previous term): upload → run → each open decision resolved as the records show
 *     (suggestion accepted when a permit was issued, otherwise waitlisted; exclusions confirmed)
 *     → every lot approved → finalized. Then its issued permits, permit usage, hourly occupancy
 *     and waitlist are stored, and the finalized placements are checked against the permits.
 *   Spring 2027 (current term): upload → run, left as a proposal for the admin to review.
 *   Campus-wide: accessibility permit records (no medical details) and the campus rules.
 *
 *   npm run seed:two-terms -w server              # skips terms that already exist
 *   npm run seed:two-terms -w server -- --replace # deletes and reloads the seeded terms
 *
 * Synthetic data only: the files are checked against data/MANIFEST.json first.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import Papa from 'papaparse';
import { env } from '../config/env.js';
import { Term } from '../models/Term.js';
import { Lot } from '../models/Lot.js';
import { Applicant } from '../models/Applicant.js';
import { Allocation } from '../models/Allocation.js';
import { AuditEvent } from '../models/AuditEvent.js';
import {
  CampusRules,
  OccupancyReading,
  Permit,
  PermitUsage,
  WaitlistEntry,
} from '../models/History.js';
import { ingestTermUpload } from '../services/ingestService.js';
import { runAllocation } from '../services/allocationService.js';
import { resolveOpenDecision } from '../services/decisionService.js';
import { approveLot, finalizeTerm } from '../services/approvalService.js';
import { importAccessibilityCsv, importGateCountsCsv } from '../services/importService.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const DATA = join(ROOT, 'data/samples/two-terms');

export const SEEDED_TERMS = [
  {
    code: '2026-autumn',
    name: 'Autumn 2026',
    startsOn: '2026-09-01',
    endsOn: '2027-02-26',
    previous: true,
  },
  { code: '2027-spring', name: 'Spring 2027', startsOn: '2027-03-01', endsOn: '2027-08-31' },
];

const read = (rel) => readFileSync(join(DATA, rel), 'utf8');
const rows = (rel) => Papa.parse(read(rel), { header: true, skipEmptyLines: true }).data;

/** Refuse to load anything that is not byte-identical to the generator's output. */
export function assertGenerated(paths) {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'data/MANIFEST.json'), 'utf8'));
  for (const rel of paths) {
    const path = `samples/two-terms/${rel}`;
    const expected = manifest.files?.[path];
    const actual = createHash('sha256')
      .update(readFileSync(join(DATA, rel)))
      .digest('hex');
    if (!expected || expected !== actual) {
      throw new Error(`${path} is not a generated file (run npm run gen:data).`);
    }
  }
}

async function removeTerm(term) {
  const termId = term._id;
  await Promise.all(
    [
      Lot,
      Applicant,
      Allocation,
      AuditEvent,
      Permit,
      PermitUsage,
      OccupancyReading,
      WaitlistEntry,
    ].map((M) => M.deleteMany({ termId })),
  );
  await Term.deleteOne({ _id: termId });
}

async function uploadAndRun(spec) {
  const term = await Term.create({
    name: spec.name,
    code: spec.code,
    startsOn: new Date(`${spec.startsOn}T00:00:00Z`),
    endsOn: new Date(`${spec.endsOn}T00:00:00Z`),
  });
  const report = await ingestTermUpload({
    term,
    applicationsCsv: read(`${spec.code}/applications.csv`),
    lotsCsv: read(`${spec.code}/lots.csv`),
    confirm: false,
  });
  if (!report.canAllocate) {
    throw new Error(`${spec.name}: upload has blocking errors: ${JSON.stringify(report.errors)}`);
  }
  await runAllocation(term);
  return term;
}

const NOTE = 'Recorded from the Autumn 2026 permit records (synthetic history).';

/** Replays the previous term's admin decisions from its records, then approves and finalizes. */
async function closePreviousTerm(term, code) {
  const permits = rows(`${code}/permits_issued.csv`);
  const permitLot = new Map(permits.map((p) => [p.applicant_id, p.lot_id]));
  const allocation = await Allocation.findOne({ termId: term._id }).lean();

  const open = allocation.placements.filter(
    (p) =>
      !p.resolved && ['NEEDS_DECISION', 'NO_LONGER_ON_CAMPUS'].some((f) => p.flags.includes(f)),
  );
  for (const p of open) {
    let action = 'waitlist';
    if (p.status === 'excluded') action = 'confirm_exclusion';
    else if (p.status === 'suggested' && permitLot.get(p.appId) === p.lotId) {
      action = 'accept_suggestion';
    }
    await resolveOpenDecision(term, p.appId, { action, note: NOTE });
  }

  for (const lot of await Lot.find({ termId: term._id }).lean()) {
    await approveLot(term, lot.lotId, { note: NOTE });
  }
  await finalizeTerm(term, { note: NOTE });

  // The finalized allocation must match the issued permits exactly.
  const final = await Allocation.findOne({ termId: term._id }).lean();
  const placedLot = new Map(
    final.placements.filter((p) => p.status === 'placed').map((p) => [p.appId, p.lotId]),
  );
  const mismatches = permits.filter((p) => placedLot.get(p.applicant_id) !== p.lot_id);
  if (mismatches.length || placedLot.size !== permits.length) {
    throw new Error(
      `${code}: finalized placements differ from permits_issued.csv ` +
        `(${placedLot.size} placed, ${permits.length} permits, ${mismatches.length} mismatches).`,
    );
  }

  // Finalize already recorded history (E10-S1); it must agree with the records, which then
  // replace it because they carry more detail (real permit ids, dates added, end-of-term status).
  const termId = term._id;
  const auto = await Permit.find({ termId, source: 'finalize' }).lean();
  const autoLot = new Map(auto.map((p) => [p.appId, p.lotId]));
  const autoMismatch = permits.filter((p) => autoLot.get(p.applicant_id) !== p.lot_id);
  if (auto.length !== permits.length || autoMismatch.length) {
    throw new Error(`${code}: permits created at finalize differ from permits_issued.csv.`);
  }
  const autoWaiting = new Set(
    (await WaitlistEntry.find({ termId, source: 'finalize' }).lean()).map((w) => w.appId),
  );
  const recordWaiting = rows(`${code}/waitlist.csv`).map((w) => w.applicant_id);
  if (
    autoWaiting.size !== recordWaiting.length ||
    recordWaiting.some((id) => !autoWaiting.has(id))
  ) {
    throw new Error(`${code}: waitlist created at finalize differs from waitlist.csv.`);
  }
  await Permit.deleteMany({ termId, source: 'finalize' });
  await WaitlistEntry.deleteMany({ termId, source: 'finalize' });

  await Permit.insertMany(
    permits.map((p) => ({
      termId,
      permitId: p.permit_id,
      appId: p.applicant_id,
      lotId: p.lot_id,
      vehicle: p.vehicle,
      bayType: p.bay_type,
      validFrom: p.valid_from,
      validTo: p.valid_to,
      status: p.status,
    })),
  );
  await PermitUsage.insertMany(
    rows(`${code}/permit_usage.csv`).map((u) => ({
      termId,
      permitId: u.permit_id,
      appId: u.applicant_id,
      lotId: u.lot_id,
      termWeekdays: Number(u.term_weekdays),
      daysUsed: Number(u.days_used),
      typicalEntry: u.typical_entry,
      typicalExit: u.typical_exit,
      lastSeen: u.last_seen,
    })),
  );
  const gate = await importGateCountsCsv(read(`${code}/occupancy_hourly.csv`), { via: 'seed' });
  if (gate.rejected) throw new Error(`${code}: ${gate.rejected} gate-count rows rejected.`);
  await WaitlistEntry.insertMany(
    rows(`${code}/waitlist.csv`).map((w) => ({
      termId,
      position: Number(w.position),
      appId: w.applicant_id,
      requestedLot: w.requested_lot,
      vehicle: w.vehicle,
      addedOn: w.added_on,
      reason: w.reason,
      statusAtTermEnd: w.status_at_term_end,
    })),
  );
}

async function seedCampusWide() {
  const run = await importAccessibilityCsv(read('accessibility_permits.csv'), { via: 'seed' });
  if (run.rejected) throw new Error(`accessibility_permits.csv: ${run.rejected} rows rejected.`);
  await CampusRules.findOneAndUpdate(
    { key: 'two-terms' },
    { key: 'two-terms', rules: JSON.parse(read('campus_rules.json')) },
    { upsert: true },
  );
  return run.stored;
}

/** Seeds into the current mongoose connection; returns what was done per term. */
export async function seedTwoTerms({ replace = false, log = console.log } = {}) {
  const files = [
    'accessibility_permits.csv',
    'campus_rules.json',
    ...SEEDED_TERMS.flatMap((t) => [`${t.code}/applications.csv`, `${t.code}/lots.csv`]),
    ...['permits_issued', 'permit_usage', 'occupancy_hourly', 'waitlist'].map(
      (f) => `2026-autumn/${f}.csv`,
    ),
  ];
  assertGenerated(files);

  const accessibilityRecords = await seedCampusWide();
  log(`Campus rules and ${accessibilityRecords} accessibility records stored.`);

  const result = {};
  for (const spec of SEEDED_TERMS) {
    const existing = await Term.findOne({ code: spec.code });
    if (existing && !replace) {
      log(`${spec.name}: already in the database, skipped (use --replace to reload).`);
      result[spec.code] = 'skipped';
      continue;
    }
    if (existing) await removeTerm(existing);
    const term = await uploadAndRun(spec);
    if (spec.previous) await closePreviousTerm(term, spec.code);
    const allocation = await Allocation.findOne({ termId: term._id }).lean();
    log(
      `${spec.name}: ${term.status === 'finalized' ? 'finalized' : 'proposal ready'} ` +
        `(${allocation.placements.length} applicants, ${allocation.summary.placed ?? '?'} placed).`,
    );
    result[spec.code] = (await Term.findById(term._id)).status;
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const replace = process.argv.includes('--replace');
  mongoose
    .connect(env.mongodbUri)
    .then(() => seedTwoTerms({ replace }))
    .then(() => mongoose.disconnect())
    .catch(async (err) => {
      console.error(err.message);
      await mongoose.disconnect();
      process.exit(1);
    });
}
