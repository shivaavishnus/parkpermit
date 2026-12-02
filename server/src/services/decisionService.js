import { resolveDecision, DECISION_ACTIONS } from '../engine/decisions.js';
import { applyMove } from '../engine/moves.js';
import { allocationConfig } from '../config/allocation.js';
import { Lot } from '../models/Lot.js';
import { Applicant } from '../models/Applicant.js';
import { Allocation } from '../models/Allocation.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { notFound } from '../errors.js';
import { toEngineLot, toEngineApplicant } from './allocationService.js';

/** Resolve actions available from the decision list: the four engine decision actions plus a move. */
export const RESOLVE_ACTIONS = Object.freeze([...DECISION_ACTIONS, 'move']);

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

function clearApproval(allocation, lotId) {
  if (!lotId) return;
  allocation.approvals = {
    ...allocation.approvals,
    [lotId]: { approved: false, approvedAt: null, overrideReason: null },
  };
}

/**
 * E5-S2: resolve one open decision. `move` runs the same engine op E6's Move dialog will use
 * (`applyMove`); the other four actions run `resolveDecision`. Both persist placements,
 * occupancy and summary back onto the term's `Allocation`, patch the applicant on reinstate,
 * and always write an `AuditEvent` with the before/after placement and the admin's note.
 */
export async function resolveOpenDecision(term, appId, body) {
  const { action, note, targetLotId, bayType, overrideReason } = body;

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
  const sourceLotId = before?.lotId ?? null;

  let result;
  let applicantPatch = null;
  let targetAfterLotId = null;

  if (action === 'move') {
    result = applyMove({
      lots: engineLots,
      placements,
      applicantsById,
      config: allocationConfig,
      appId,
      targetLotId,
      bayType,
      note,
      overrideReason,
    });
    targetAfterLotId = targetLotId;
  } else {
    result = resolveDecision({
      lots: engineLots,
      placements,
      applicantsById,
      config: allocationConfig,
      appId,
      action,
      note,
    });
    applicantPatch = result.applicantPatch;
  }

  allocation.placements = result.placements;
  allocation.occupancy = result.occupancy;
  allocation.summary = result.summary;
  if (action === 'move') {
    clearApproval(allocation, sourceLotId);
    clearApproval(allocation, targetAfterLotId);
  }
  allocation.version += 1;
  await allocation.save();

  if (applicantPatch) {
    await Applicant.updateOne({ termId: term._id, appId }, { $set: applicantPatch });
  }

  const after = result.placements.find((p) => p.appId === appId);
  await AuditEvent.create({
    termId: term._id,
    action: action === 'move' ? 'move' : `decision:${action}`,
    appId,
    before,
    after,
    note: after?.decision?.note ?? note,
    at: new Date(),
  });

  return listDecisions(term, {});
}
