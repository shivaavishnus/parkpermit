import { previewMove as enginePreviewMove, applyMove, restorePlacement } from '../engine/moves.js';
import { allocationConfig } from '../config/allocation.js';
import { Lot } from '../models/Lot.js';
import { Applicant } from '../models/Applicant.js';
import { Allocation } from '../models/Allocation.js';
import { AuditEvent } from '../models/AuditEvent.js';
import { notFound, conflictVersion, ruleBlocked } from '../errors.js';
import { toEngineLot, toEngineApplicant } from './allocationService.js';
import { assertEditable } from './auditService.js';

async function loadEngineState(term) {
  const [lots, applicants] = await Promise.all([
    Lot.find({ termId: term._id }).lean(),
    Applicant.find({ termId: term._id }).lean(),
  ]);
  return {
    engineLots: lots.map(toEngineLot),
    applicantsById: new Map(applicants.map((a) => [a.appId, toEngineApplicant(a)])),
  };
}

/** Moving an applicant reopens the source and target lot's approval (ARCHITECTURE.md §5.4). */
export function clearApproval(allocation, lotId) {
  if (!lotId) return;
  allocation.approvals = {
    ...allocation.approvals,
    [lotId]: { approved: false, approvedAt: null, overrideReason: null },
  };
}

/** Runs the engine's `applyMove` and reports the placement it replaced, for the caller to persist. */
export function computeMove({
  engineLots,
  applicantsById,
  placements,
  appId,
  targetLotId,
  bayType,
  note,
  overrideReason,
}) {
  const before = placements.find((p) => p.appId === appId) ?? null;
  const sourceLotId = before?.lotId ?? null;
  const result = applyMove({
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
  return { result, before, sourceLotId };
}

/** E6-S1: a live, read-only check for one candidate move. No write. */
export async function previewMove(term, { appId, targetLotId, bayType }) {
  const allocation = await Allocation.findOne({ termId: term._id }).lean();
  if (!allocation) throw notFound('No allocation has been run for this term yet.');
  const { engineLots, applicantsById } = await loadEngineState(term);
  const preview = enginePreviewMove({
    lots: engineLots,
    placements: allocation.placements,
    applicantsById,
    config: allocationConfig,
    appId,
    targetLotId,
    bayType,
  });
  const publicPreview = { ...preview };
  delete publicPreview._next;
  return publicPreview;
}

/**
 * E6-S2: recheck the move server-side, persist it, reopen the source and target lot's
 * approval, bump `version` and write an `AuditEvent`. Rejects with `CONFLICT_VERSION` if
 * `expectedVersion` no longer matches the stored proposal (optimistic concurrency).
 */
export async function commitMove(
  term,
  appId,
  { targetLotId, bayType, note, overrideReason, expectedVersion },
) {
  assertEditable(term);
  const allocation = await Allocation.findOne({ termId: term._id });
  if (!allocation) throw notFound('No allocation has been run for this term yet.');
  if (allocation.version !== expectedVersion) {
    throw conflictVersion();
  }

  const { engineLots, applicantsById } = await loadEngineState(term);
  const placements = allocation.placements.map((p) => p.toObject());
  const { result, before, sourceLotId } = computeMove({
    engineLots,
    applicantsById,
    placements,
    appId,
    targetLotId,
    bayType,
    note,
    overrideReason,
  });

  allocation.placements = result.placements;
  allocation.occupancy = result.occupancy;
  allocation.summary = result.summary;
  clearApproval(allocation, sourceLotId);
  clearApproval(allocation, targetLotId);
  allocation.version += 1;
  await allocation.save();

  const after = result.placements.find((p) => p.appId === appId);
  await AuditEvent.create({
    termId: term._id,
    action: 'move',
    appId,
    before,
    after,
    note: after?.decision?.note ?? note,
    overrideReason: overrideReason || null,
    lotId: targetLotId,
    at: new Date(),
  });

  return {
    version: allocation.version,
    placements: result.placements,
    occupancy: result.occupancy,
    summary: result.summary,
  };
}

/** E6-S3: restore the term's most recent not-yet-undone move and record a separate audit event. */
export async function undoLastMove(term) {
  assertEditable(term);
  const lastMove = await AuditEvent.findOne({
    termId: term._id,
    action: 'move',
    undone: { $ne: true },
  }).sort({ at: -1 });
  if (!lastMove) throw ruleBlocked('There is no move to undo.');

  const allocation = await Allocation.findOne({ termId: term._id });
  if (!allocation) throw notFound('No allocation has been run for this term yet.');

  const { engineLots, applicantsById } = await loadEngineState(term);
  const placements = allocation.placements.map((p) => p.toObject());
  const beforeUndo = placements.find((p) => p.appId === lastMove.appId) ?? null;

  const result = restorePlacement({
    lots: engineLots,
    placements,
    applicantsById,
    config: allocationConfig,
    previous: lastMove.before,
  });

  allocation.placements = result.placements;
  allocation.occupancy = result.occupancy;
  allocation.summary = result.summary;
  clearApproval(allocation, beforeUndo?.lotId);
  clearApproval(allocation, lastMove.before?.lotId);
  allocation.version += 1;
  await allocation.save();

  lastMove.undone = true;
  await lastMove.save();

  await AuditEvent.create({
    termId: term._id,
    action: 'undo',
    appId: lastMove.appId,
    before: beforeUndo,
    after: lastMove.before,
    note: 'Undo of the last move.',
    at: new Date(),
  });

  return {
    version: allocation.version,
    placements: result.placements,
    occupancy: result.occupancy,
    summary: result.summary,
  };
}
