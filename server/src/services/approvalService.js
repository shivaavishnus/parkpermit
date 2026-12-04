import { Allocation } from '../models/Allocation.js';
import { Applicant } from '../models/Applicant.js';
import { Lot } from '../models/Lot.js';
import { conflictVersion, notFound, ruleBlocked } from '../errors.js';
import { assertEditable, recordEvent } from './auditService.js';
import { recordFinalizedHistory } from './historyService.js';
import { allocationConfig } from '../config/allocation.js';

const OPEN_FLAGS = ['NEEDS_DECISION', 'NO_LONGER_ON_CAMPUS'];
const isOpen = (p) => !p.resolved && OPEN_FLAGS.some((flag) => (p.flags ?? []).includes(flag));
const unapproved = () => ({ approved: false, approvedAt: null, overrideReason: null });

async function loadAllocation(term, expectedVersion) {
  const allocation = await Allocation.findOne({ termId: term._id });
  if (!allocation) throw notFound('No allocation has been run for this term yet.');
  if (expectedVersion != null && allocation.version !== expectedVersion) throw conflictVersion();
  return allocation;
}

/** Why a lot cannot be approved yet (empty when it can). Override covers only the >100% rule. */
export function approvalBlockers(allocation, lotId, overrideReason) {
  const blockers = [];
  const open = allocation.placements.filter((p) => p.lotId === lotId && isOpen(p)).length;
  if (open > 0) blockers.push(`${open} decision${open === 1 ? '' : 's'} in this lot still open.`);
  const occ = allocation.occupancy?.[lotId];
  const over = Boolean(occ?.car?.over || occ?.bike?.over);
  if (over && !overrideReason?.trim()) {
    blockers.push('Peak occupancy is over 100% of general capacity; record an override reason.');
  }
  const accessibleOver = ['car', 'bike'].some(
    (v) => occ?.[v] && occ[v].accessibleUsed > occ[v].accessibleCap,
  );
  if (accessibleOver)
    blockers.push('Accessible bays are over capacity; this cannot be overridden.');
  return { blockers, over };
}

/** E7-S1: approve one lot. Timestamped, audited, bumps the proposal version. */
export async function approveLot(term, lotId, { overrideReason, note, expectedVersion } = {}) {
  assertEditable(term);
  const allocation = await loadAllocation(term, expectedVersion);
  if (!(await Lot.exists({ termId: term._id, lotId }))) throw notFound('Lot not found.');

  const { blockers, over } = approvalBlockers(allocation, lotId, overrideReason);
  if (blockers.length) throw ruleBlocked(blockers.join(' '), { blockers });

  const before = allocation.approvals?.[lotId] ?? unapproved();
  const after = {
    approved: true,
    approvedAt: new Date(),
    overrideReason: over ? overrideReason.trim() : null,
  };
  allocation.approvals = { ...allocation.approvals, [lotId]: after };
  allocation.version += 1;
  await allocation.save();
  await recordEvent(term, over ? 'approve:override' : 'approve', {
    lotId,
    before,
    after,
    note: note ?? '',
    overrideReason: after.overrideReason,
  });
  return { lotId, approval: after, version: allocation.version };
}

/** E7-S1: withdraw an approval. */
export async function unapproveLot(term, lotId, { note, expectedVersion } = {}) {
  assertEditable(term);
  const allocation = await loadAllocation(term, expectedVersion);
  const before = allocation.approvals?.[lotId];
  if (!before) throw notFound('Lot not found.');
  const after = unapproved();
  allocation.approvals = { ...allocation.approvals, [lotId]: after };
  allocation.version += 1;
  await allocation.save();
  await recordEvent(term, 'unapprove', { lotId, before, after, note: note ?? '' });
  return { lotId, approval: after, version: allocation.version };
}

/**
 * E7-S2: freeze the term. Every lot must be approved and every decision resolved, so each
 * applicant has an outcome the admin chose. Never automatic: only this explicit call finalizes.
 */
export async function finalizeTerm(term, { note, expectedVersion } = {}) {
  assertEditable(term);
  const allocation = await loadAllocation(term, expectedVersion);
  const lots = await Lot.find({ termId: term._id }).lean();
  const notApproved = lots
    .filter((l) => !allocation.approvals?.[l.lotId]?.approved)
    .map((l) => l.lotId);
  const open = allocation.placements.filter(isOpen).map((p) => p.appId);
  const blockers = [];
  if (notApproved.length) blockers.push(`Lots not approved: ${notApproved.join(', ')}.`);
  if (open.length) blockers.push(`${open.length} decision(s) still open.`);
  if (blockers.length) {
    throw ruleBlocked(blockers.join(' '), { notApproved, openDecisions: open.slice(0, 50) });
  }

  const at = new Date();
  allocation.status = 'finalized';
  allocation.finalizedAt = at;
  await allocation.save();
  term.status = 'finalized';
  term.finalizedAt = at;
  await term.save();
  const applicants = await Applicant.find({ termId: term._id }).lean();
  const history = await recordFinalizedHistory(term, allocation, applicants, allocationConfig);
  await recordEvent(term, 'finalize', {
    before: { status: 'allocated' },
    after: { status: 'finalized', summary: allocation.summary, history },
    note: note ?? '',
  });
  return { status: term.status, finalizedAt: at, history };
}

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * E7-S2: the allocation export (applicant id, lot, bay type, shift, choice rank, status,
 * reason). Accessibility appears only as `bay_type=accessible`; no names, no other attributes.
 */
export async function exportCsv(term) {
  if (term.status !== 'finalized') {
    throw ruleBlocked('Finalize the term before exporting the allocation.');
  }
  const [allocation, applicants] = await Promise.all([
    Allocation.findOne({ termId: term._id }).lean(),
    Applicant.find({ termId: term._id }, { appId: 1, shift: 1 }).lean(),
  ]);
  const shiftOf = new Map(applicants.map((a) => [a.appId, a.shift]));
  const header = ['applicant_id', 'lot_id', 'bay_type', 'shift', 'choice_rank', 'status', 'reason'];
  const rows = [...allocation.placements]
    .sort((a, b) => a.appId.localeCompare(b.appId))
    .map((p) =>
      [
        p.appId,
        p.lotId ?? '',
        p.lotId ? p.bayType : '',
        shiftOf.get(p.appId) ?? '',
        p.choiceRank ?? '',
        p.status,
        p.reason,
      ]
        .map(csvCell)
        .join(','),
    );
  return `${header.join(',')}\n${rows.join('\n')}\n`;
}
