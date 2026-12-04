import { Term } from '../models/Term.js';
import { Lot } from '../models/Lot.js';
import { Applicant } from '../models/Applicant.js';
import { AccessibilityRecord, Permit, WaitlistEntry } from '../models/History.js';
import { notFound, ruleBlocked } from '../errors.js';
import { recordEvent } from './auditService.js';

/** E10-S5: create a term, optionally copying the lots of a previous one. */
export async function createTerm({ name, fromTermId, startsOn, endsOn }) {
  let previous = null;
  if (fromTermId) {
    previous = await Term.findById(fromTermId);
    if (!previous) throw notFound('Previous term not found.');
  }
  const term = await Term.create({
    name,
    startsOn: startsOn ? new Date(`${startsOn}T00:00:00Z`) : null,
    endsOn: endsOn ? new Date(`${endsOn}T00:00:00Z`) : null,
    previousTermId: previous?._id ?? null,
  });
  if (previous) {
    const lots = await Lot.find({ termId: previous._id }).lean();
    if (lots.length) {
      await Lot.insertMany(
        lots.map(({ _id, __v, termId: _t, ...l }) => ({ ...l, termId: term._id })),
      );
    }
    await recordEvent(term, 'term:from-previous', {
      after: { previousTerm: previous.name, lotsCopied: lots.length },
    });
  }
  return term;
}

/** The term to compare against: the linked previous term, else the latest earlier term with permits. */
async function previousTermFor(term) {
  if (term.previousTermId) return Term.findById(term.previousTermId).lean();
  const withPermits = await Permit.distinct('termId', { termId: { $ne: term._id } });
  if (!withPermits.length) return null;
  const candidates = await Term.find({ _id: { $in: withPermits } })
    .sort({ endsOn: -1, createdAt: -1 })
    .lean();
  return candidates[0] ?? null;
}

const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : null);

/**
 * E10-S5: what carries over from the previous term. Advisory only — nothing here changes
 * placement or ranking; the admin decides what to do with each list.
 */
export async function carryOverReport(term) {
  const previous = await previousTermFor(term);
  const applicants = await Applicant.find(
    { termId: term._id },
    {
      appId: 1,
      active: 1,
      accessibility: 1,
    },
  ).lean();
  const current = new Map(applicants.map((a) => [a.appId, a]));
  const empty = {
    previousTerm: null,
    returning: [],
    previousWaitlist: [],
    stalePermits: [],
    accessibilityWithoutRecord: [],
  };
  if (!previous)
    return { ...empty, accessibilityWithoutRecord: await missingRecords(term, applicants) };

  const [prevApplicants, waitlist, permits] = await Promise.all([
    Applicant.find({ termId: previous._id }, { appId: 1 }).lean(),
    WaitlistEntry.find({ termId: previous._id }).sort({ position: 1 }).lean(),
    Permit.find({ termId: previous._id, status: 'active' }).sort({ permitId: 1 }).lean(),
  ]);
  const prevIds = new Set(prevApplicants.map((a) => a.appId));
  return {
    previousTerm: { id: previous._id, name: previous.name, status: previous.status },
    returning: applicants
      .filter((a) => prevIds.has(a.appId))
      .map((a) => a.appId)
      .sort(),
    previousWaitlist: waitlist.map((w) => ({
      appId: w.appId,
      position: w.position,
      requestedLot: w.requestedLot,
      statusAtTermEnd: w.statusAtTermEnd,
      reapplied: current.has(w.appId),
    })),
    stalePermits: permits
      .filter((p) => current.get(p.appId)?.active === false)
      .map((p) => ({
        permitId: p.permitId,
        appId: p.appId,
        lotId: p.lotId,
        termId: previous._id,
        reason: 'Holder is marked not on campus in this term.',
      })),
    accessibilityWithoutRecord: await missingRecords(term, applicants),
  };
}

/** Applicants marked as accessibility permit holders with no record valid on the term start. */
async function missingRecords(term, applicants) {
  const holders = applicants.filter((a) => a.accessibility).map((a) => a.appId);
  if (!holders.length) return [];
  const on = day(term.startsOn);
  const records = await AccessibilityRecord.find({ appId: { $in: holders } }).lean();
  const valid = new Set(
    records.filter((r) => !on || (r.validFrom <= on && on <= r.validUntil)).map((r) => r.appId),
  );
  return holders.filter((id) => !valid.has(id)).sort();
}

/** E10-S5: the admin cancels a permit (for example a holder who left campus), with a note. */
export async function cancelPermit(termId, permitId, { note }) {
  const term = await Term.findById(termId);
  if (!term) throw notFound('Term not found.');
  const permit = await Permit.findOne({ termId: term._id, permitId });
  if (!permit) throw notFound('Permit not found.');
  if (permit.status === 'cancelled') throw ruleBlocked('This permit is already cancelled.');
  const before = { status: permit.status };
  permit.status = 'cancelled';
  permit.cancelledAt = new Date();
  permit.cancelNote = note;
  await permit.save();
  await recordEvent(term, 'permit:cancel', {
    appId: permit.appId,
    lotId: permit.lotId,
    before,
    after: { status: 'cancelled', permitId },
    note,
  });
  return { permitId, status: 'cancelled', cancelledAt: permit.cancelledAt };
}
