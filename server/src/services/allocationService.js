import { allocate } from '../engine/index.js';
import { allocationConfig } from '../config/allocation.js';
import { Lot } from '../models/Lot.js';
import { Applicant } from '../models/Applicant.js';
import { Allocation } from '../models/Allocation.js';
import { notFound, ruleBlocked } from '../errors.js';
import { recordEvent } from './auditService.js';
import { pastOccupancyForLot } from './historyService.js';

export const toEngineLot = (doc) => ({
  lotId: doc.lotId,
  name: doc.name,
  block: doc.block,
  car: doc.car,
  bike: doc.bike,
  distances: doc.distances,
  pastPeakCount: doc.pastPeakCount,
});

export const toEngineApplicant = (doc) => ({
  appId: doc.appId,
  type: doc.type,
  homeBlock: doc.homeBlock,
  vehicle: doc.vehicle,
  shift: doc.shift,
  windows: doc.windows,
  prefs: doc.prefs,
  accessibility: doc.accessibility,
  active: doc.active,
  dataFlags: doc.dataFlags,
});

const defaultApproval = () => ({ approved: false, approvedAt: null, overrideReason: null });

/** Per-lot occupancy (engine output) plus display name/block and approval state (E7). */
async function buildLotsDto(term, allocation) {
  const lots = await Lot.find({ termId: term._id }).lean();
  return Object.fromEntries(
    lots.map((lot) => [
      lot.lotId,
      {
        lotId: lot.lotId,
        name: lot.name,
        block: lot.block,
        distances: lot.distances,
        ...allocation.occupancy[lot.lotId],
        approval: allocation.approvals?.[lot.lotId] ?? defaultApproval(),
      },
    ]),
  );
}

async function toAllocationDto(term, allocation) {
  return {
    status: allocation.status,
    termStatus: term.status,
    finalizedAt: allocation.finalizedAt ?? null,
    /** Lots were edited after this proposal was run (E10-S4). */
    stale: Boolean(term.lotsChangedAt && term.lotsChangedAt > allocation.runAt),
    runAt: allocation.runAt,
    version: allocation.version,
    summary: allocation.summary,
    lots: await buildLotsDto(term, allocation),
    placements: allocation.placements,
  };
}

/**
 * Run the engine against a term's current lots and applicants and persist the result as
 * that term's proposal (E3). Each run replaces any existing proposal outright — there are
 * no moves yet (E6) for a rerun to disturb — and moves the term to `allocated`.
 */
export async function runAllocation(term) {
  if (term.status === 'draft') {
    throw ruleBlocked('Upload applications and lots before running an allocation.');
  }
  if (term.status === 'finalized') {
    throw ruleBlocked('This term is finalized and read-only.');
  }

  const [lots, applicants] = await Promise.all([
    Lot.find({ termId: term._id }).lean(),
    Applicant.find({ termId: term._id }).lean(),
  ]);

  const { placements, occupancy, summary } = allocate({
    lots: lots.map(toEngineLot),
    applicants: applicants.map(toEngineApplicant),
    config: allocationConfig,
  });

  const approvals = Object.fromEntries(lots.map((lot) => [lot.lotId, defaultApproval()]));

  await Allocation.deleteOne({ termId: term._id });
  const allocation = await Allocation.create({
    termId: term._id,
    status: 'proposed',
    configSnapshot: allocationConfig,
    placements,
    occupancy,
    approvals,
    summary,
    runAt: new Date(),
    version: 1,
  });

  term.status = 'allocated';
  term.lotsChangedAt = null;
  await term.save();
  await recordEvent(term, 'run', { after: { summary, version: 1 } });

  return toAllocationDto(term, allocation);
}

/** Summary + lots + placements for a term's current proposal, optionally filtered. */
export async function getAllocation(term, { lot, flag, status } = {}) {
  const allocation = await Allocation.findOne({ termId: term._id }).lean();
  if (!allocation) throw notFound('No allocation has been run for this term yet.');

  const dto = await toAllocationDto(term, allocation);
  if (lot) dto.placements = dto.placements.filter((p) => p.lotId === lot);
  if (status) dto.placements = dto.placements.filter((p) => p.status === status);
  if (flag) dto.placements = dto.placements.filter((p) => p.flags.includes(flag));
  return dto;
}

/**
 * One lot's per-window occupancy (both vehicle pools), its approval state, the term's
 * accessibility summary (E4-S3's confirmation tick is term-wide, not per lot), and the
 * placements that sit in it, enriched with each applicant's type/shift/vehicle for display.
 */
export async function getLotDetail(term, lotId) {
  const [lot, allocation, applicants, pastOccupancy] = await Promise.all([
    Lot.findOne({ termId: term._id, lotId }).lean(),
    Allocation.findOne({ termId: term._id }).lean(),
    Applicant.find({ termId: term._id }).lean(),
    pastOccupancyForLot(term, lotId),
  ]);
  if (!lot) throw notFound('Lot not found.');

  const applicantById = new Map(applicants.map((a) => [a.appId, a]));
  const placements = (allocation?.placements ?? [])
    .filter((p) => p.lotId === lotId)
    .map((p) => {
      const applicant = applicantById.get(p.appId);
      return {
        ...p,
        type: applicant?.type ?? null,
        shift: applicant?.shift ?? null,
        vehicle: applicant?.vehicle ?? null,
        homeBlock: applicant?.homeBlock ?? null,
        arrivalTime: applicant?.arrivalTime ?? '',
        departureTime: applicant?.departureTime ?? '',
        prefs: applicant?.prefs ?? [],
        accessibility: applicant?.accessibility ?? false,
      };
    });

  return {
    lot: {
      lotId: lot.lotId,
      name: lot.name,
      block: lot.block,
      car: lot.car,
      bike: lot.bike,
      pastPeakCount: lot.pastPeakCount ?? null,
    },
    termStatus: term.status,
    version: allocation?.version ?? null,
    pastOccupancy,
    occupancy: allocation?.occupancy?.[lotId] ?? null,
    approval: allocation?.approvals?.[lotId] ?? null,
    accessibility: allocation?.summary?.accessibility ?? null,
    placements,
  };
}
