import { allocate } from '../engine/index.js';
import { allocationConfig } from '../config/allocation.js';
import { Lot } from '../models/Lot.js';
import { Applicant } from '../models/Applicant.js';
import { Allocation } from '../models/Allocation.js';
import { notFound, ruleBlocked } from '../errors.js';

const toEngineLot = (doc) => ({
  lotId: doc.lotId,
  name: doc.name,
  block: doc.block,
  car: doc.car,
  bike: doc.bike,
  distances: doc.distances,
  pastPeakCount: doc.pastPeakCount,
});

const toEngineApplicant = (doc) => ({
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

const toAllocationDto = (allocation) => ({
  status: allocation.status,
  runAt: allocation.runAt,
  version: allocation.version,
  summary: allocation.summary,
  lots: allocation.occupancy,
  placements: allocation.placements,
});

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

  await Allocation.deleteOne({ termId: term._id });
  const allocation = await Allocation.create({
    termId: term._id,
    status: 'proposed',
    configSnapshot: allocationConfig,
    placements,
    occupancy,
    summary,
    runAt: new Date(),
    version: 1,
  });

  term.status = 'allocated';
  await term.save();

  return toAllocationDto(allocation);
}

/** Summary + lots + placements for a term's current proposal, optionally filtered. */
export async function getAllocation(term, { lot, flag, status } = {}) {
  const allocation = await Allocation.findOne({ termId: term._id }).lean();
  if (!allocation) throw notFound('No allocation has been run for this term yet.');

  const dto = toAllocationDto(allocation);
  if (lot) dto.placements = dto.placements.filter((p) => p.lotId === lot);
  if (status) dto.placements = dto.placements.filter((p) => p.status === status);
  if (flag) dto.placements = dto.placements.filter((p) => p.flags.includes(flag));
  return dto;
}

/** One lot's per-window occupancy (both vehicle pools) and the placements that sit in it. */
export async function getLotDetail(term, lotId) {
  const [lot, allocation] = await Promise.all([
    Lot.findOne({ termId: term._id, lotId }).lean(),
    Allocation.findOne({ termId: term._id }).lean(),
  ]);
  if (!lot) throw notFound('Lot not found.');

  return {
    lot: {
      lotId: lot.lotId,
      name: lot.name,
      block: lot.block,
      car: lot.car,
      bike: lot.bike,
    },
    occupancy: allocation?.occupancy?.[lotId] ?? null,
    placements: (allocation?.placements ?? []).filter((p) => p.lotId === lotId),
  };
}
