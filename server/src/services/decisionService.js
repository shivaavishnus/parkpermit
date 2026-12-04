import { resolveDecision, DECISION_ACTIONS } from '../engine/decisions.js';
import { allocationConfig } from '../config/allocation.js';
import { Lot } from '../models/Lot.js';
import { Applicant } from '../models/Applicant.js';
import { Allocation } from '../models/Allocation.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { notFound } from '../errors.js';
import { toEngineLot, toEngineApplicant } from './allocationService.js';
import { assertEditable } from './auditService.js';
import { clearApproval } from './moveService.js';

export { DECISION_ACTIONS };

const OPEN_FLAGS = ['NEEDS_DECISION', 'NO_LONGER_ON_CAMPUS'];
const isOpen = (p) => !p.resolved && OPEN_FLAGS.some((flag) => p.flags.includes(flag));

/** APP_FLOW.md order: accessibility unmet, then inactive, then unplaced, then suggested. */
function priorityRank(placement, applicant) {
  if (applicant?.accessibility && placement.status === 'unplaced') return 0;
  if (placement.status === 'excluded') return 1;
  if (placement.status === 'unplaced') return 2;
  if (placement.status === 'suggested') return 3;
  return 4;
}

function enrich(placement, applicant, lotNameOf) {
  return {
    ...placement,
    type: applicant?.type ?? null,
    vehicle: applicant?.vehicle ?? null,
    shift: applicant?.shift ?? null,
    homeBlock: applicant?.homeBlock ?? null,
    prefs: applicant?.prefs ?? [],
    accessibility: applicant?.accessibility ?? false,
    lotName: placement.lotId ? (lotNameOf.get(placement.lotId) ?? placement.lotId) : null,
  };
}

/** E5-S1: applicants with an open decision, sorted and optionally filtered by lot or flag. */
export async function listDecisions(term, { lot, flag } = {}) {
  const allocation = await Allocation.findOne({ termId: term._id }).lean();
  if (!allocation) throw notFound('No allocation has been run for this term yet.');

  const [lots, applicants] = await Promise.all([
    Lot.find({ termId: term._id }).lean(),
    Applicant.find({ termId: term._id }).lean(),
  ]);
  const applicantById = new Map(applicants.map((a) => [a.appId, a]));
  const lotNameOf = new Map(lots.map((l) => [l.lotId, l.name]));

  const open = allocation.placements.filter(isOpen);
  const count = open.length;
  const availableFlags = Array.from(new Set(open.flatMap((p) => p.flags))).sort();

  let items = open
    .map((p) => enrich(p, applicantById.get(p.appId), lotNameOf))
    .sort(
      (a, b) =>
        priorityRank(a, applicantById.get(a.appId)) - priorityRank(b, applicantById.get(b.appId)) ||
        a.appId.localeCompare(b.appId),
    );

  if (lot) items = items.filter((p) => p.lotId === lot);
  if (flag) items = items.filter((p) => p.flags.includes(flag));

  return {
    count,
    items,
    lots: lots.map((l) => ({ lotId: l.lotId, name: l.name })),
    flags: availableFlags,
  };
}

/**
 * E5-S2: resolve one open decision (accept a suggestion, waitlist, confirm an exclusion, or
 * reinstate). Moving an applicant to resolve a decision now goes through the dedicated
 * `moveService`/`POST /terms/:termId/moves` instead (E6) — see DECISIONS.md checkpoint 6.
 * Persists placements, occupancy and summary back onto the term's `Allocation`, patches the
 * applicant on reinstate, and always writes an `AuditEvent` with the before/after placement.
 */
export async function resolveOpenDecision(term, appId, { action, note }) {
  assertEditable(term);
  const allocation = await Allocation.findOne({ termId: term._id });
  if (!allocation) throw notFound('No allocation has been run for this term yet.');

  const [lots, applicants] = await Promise.all([
    Lot.find({ termId: term._id }).lean(),
    Applicant.find({ termId: term._id }).lean(),
  ]);
  const engineLots = lots.map(toEngineLot);
  const applicantsById = new Map(applicants.map((a) => [a.appId, toEngineApplicant(a)]));
  const placements = allocation.placements.map((p) => p.toObject());

  const before = placements.find((p) => p.appId === appId) ?? null;

  const result = resolveDecision({
    lots: engineLots,
    placements,
    applicantsById,
    config: allocationConfig,
    appId,
    action,
    note,
  });

  allocation.placements = result.placements;
  allocation.occupancy = result.occupancy;
  allocation.summary = result.summary;
  // A decision changes who sits in a lot, so it reopens that lot's approval like a move does.
  clearApproval(allocation, before?.lotId);
  clearApproval(allocation, result.placements.find((p) => p.appId === appId)?.lotId);
  allocation.version += 1;
  await allocation.save();

  if (result.applicantPatch) {
    await Applicant.updateOne({ termId: term._id, appId }, { $set: result.applicantPatch });
  }

  const after = result.placements.find((p) => p.appId === appId);
  await AuditEvent.create({
    termId: term._id,
    action: `decision:${action}`,
    appId,
    before,
    after,
    note: after?.decision?.note ?? note,
    at: new Date(),
  });

  return listDecisions(term, {});
}
