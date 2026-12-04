import { Term } from '../models/Term.js';
import { Allocation } from '../models/Allocation.js';
import { Applicant } from '../models/Applicant.js';
import { Lot } from '../models/Lot.js';
import {
  AccessibilityRecord,
  CampusRules,
  OccupancyReading,
  Permit,
  PermitUsage,
  WaitlistEntry,
} from '../models/History.js';

export const PAST_OCCUPANCY_NOTE = 'Includes visitors and contractors; context only.';

/**
 * Average and highest observed count per hour for one lot, from the most recent other term
 * with gate readings. Shown as context; never used in capacity math.
 */
export async function pastOccupancyForLot(term, lotId) {
  const latest = await OccupancyReading.findOne({ lotId, termId: { $ne: term._id } })
    .sort({ date: -1 })
    .lean();
  if (!latest) return null;
  const [source, rows] = await Promise.all([
    Term.findById(latest.termId).lean(),
    OccupancyReading.aggregate([
      { $match: { termId: latest.termId, lotId } },
      {
        $group: {
          _id: { vehicle: '$vehicle', hour: '$hour' },
          avg: { $avg: '$observedCount' },
          max: { $max: '$observedCount' },
          days: { $sum: 1 },
        },
      },
    ]),
  ]);
  const byVehicle = { car: [], bike: [] };
  for (const r of rows) {
    byVehicle[r._id.vehicle]?.push({
      hour: r._id.hour,
      avg: Math.round(r.avg * 10) / 10,
      max: r.max,
    });
  }
  for (const list of Object.values(byVehicle)) list.sort((a, b) => a.hour - b.hour);
  return {
    termName: source?.name ?? null,
    days: rows.length ? Math.max(...rows.map((r) => r.days)) : 0,
    note: PAST_OCCUPANCY_NOTE,
    car: byVehicle.car,
    bike: byVehicle.bike,
  };
}

/** Counts of every stored history record, per term, for the admin and for verification. */
export async function historySummary() {
  const terms = await Term.find().sort({ createdAt: 1 }).lean();
  const perTerm = await Promise.all(
    terms.map(async (t) => {
      const [permits, usage, occupancyReadings, waitlist] = await Promise.all([
        Permit.countDocuments({ termId: t._id }),
        PermitUsage.countDocuments({ termId: t._id }),
        OccupancyReading.countDocuments({ termId: t._id }),
        WaitlistEntry.countDocuments({ termId: t._id }),
      ]);
      return {
        id: t._id,
        name: t.name,
        code: t.code ?? null,
        status: t.status,
        permits,
        usage,
        occupancyReadings,
        waitlist,
      };
    }),
  );
  const [accessibilityRecords, rules] = await Promise.all([
    AccessibilityRecord.countDocuments(),
    CampusRules.findOne().sort({ updatedAt: -1 }).lean(),
  ]);
  return { terms: perTerm, accessibilityRecords, campusRules: rules?.rules ?? null };
}

const isoDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

/**
 * E10-S1: turn a just-finalized allocation into history — one active permit per placed
 * applicant and a waitlist ordered by campus priority group, then application id.
 * Returns the counts written.
 */
export async function recordFinalizedHistory(term, allocation, applicants, config) {
  const byId = new Map(applicants.map((a) => [a.appId, a]));
  const prefix = `PMT-${term.code ?? String(term._id).slice(-6)}`;
  const finalizedOn = isoDate(term.finalizedAt ?? new Date());
  const placed = allocation.placements
    .filter((p) => p.status === 'placed' && p.lotId)
    .sort((a, b) => a.appId.localeCompare(b.appId));
  const permits = placed.map((p, i) => ({
    termId: term._id,
    permitId: `${prefix}-${String(i + 1).padStart(4, '0')}`,
    appId: p.appId,
    lotId: p.lotId,
    vehicle: byId.get(p.appId)?.vehicle ?? 'car',
    bayType: p.bayType === 'accessible' ? 'accessible' : 'general',
    validFrom: isoDate(term.startsOn) || finalizedOn,
    validTo: isoDate(term.endsOn),
    status: 'active',
    source: 'finalize',
  }));
  const rank = (appId) => config.typeRank[byId.get(appId)?.type] ?? 99;
  const waiting = allocation.placements
    .filter((p) => p.status === 'waitlisted')
    .sort((a, b) => rank(a.appId) - rank(b.appId) || a.appId.localeCompare(b.appId));
  const waitlist = waiting.map((p, i) => ({
    termId: term._id,
    position: i + 1,
    appId: p.appId,
    requestedLot: byId.get(p.appId)?.prefs?.[0] ?? '',
    vehicle: byId.get(p.appId)?.vehicle ?? 'car',
    addedOn: finalizedOn,
    reason: p.decision?.note ? `Waitlisted by the administrator: ${p.decision.note}` : 'Waitlisted',
    statusAtTermEnd: 'still_waiting',
    source: 'finalize',
  }));
  if (permits.length) await Permit.insertMany(permits);
  if (waitlist.length) await WaitlistEntry.insertMany(waitlist);
  return { permits: permits.length, waitlist: waitlist.length };
}

/** E10-S2: one row per term with its headline results and history counts, newest first. */
export async function historyTerms() {
  const terms = await Term.find().sort({ startsOn: -1, createdAt: -1 }).lean();
  const ids = terms.map((t) => t._id);
  const [allocations, permitCounts, waitCounts, readingCounts] = await Promise.all([
    Allocation.find(
      { termId: { $in: ids } },
      { termId: 1, summary: 1, runAt: 1, status: 1 },
    ).lean(),
    countBy(Permit, ids, { status: 'active' }),
    countBy(WaitlistEntry, ids),
    countBy(OccupancyReading, ids),
  ]);
  const allocOf = new Map(allocations.map((a) => [String(a.termId), a]));
  return {
    items: terms.map((t) => {
      const s = allocOf.get(String(t._id))?.summary ?? null;
      return {
        id: t._id,
        name: t.name,
        code: t.code ?? null,
        status: t.status,
        startsOn: t.startsOn ?? null,
        endsOn: t.endsOn ?? null,
        finalizedAt: t.finalizedAt ?? null,
        applicants: t.uploadSummary?.applicants ?? null,
        placed: s?.placed ?? null,
        inChoicePct: s?.inChoicePct ?? null,
        maxPeakPct: s?.maxPeakPct ?? null,
        accessibilityOk: s ? Boolean(s.accessibility?.ok) : null,
        activePermits: permitCounts.get(String(t._id)) ?? 0,
        waitlist: waitCounts.get(String(t._id)) ?? 0,
        occupancyReadings: readingCounts.get(String(t._id)) ?? 0,
      };
    }),
  };
}

async function countBy(Model, termIds, extra = {}) {
  const rows = await Model.aggregate([
    { $match: { termId: { $in: termIds }, ...extra } },
    { $group: { _id: '$termId', n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r.n]));
}

const strip = ({ _id, __v, termId: _t, ...rest }) => rest;

/** E10-S2: a term's permits with how each was used (bay type only; no names). */
export async function termPermits(term) {
  const [permits, usage] = await Promise.all([
    Permit.find({ termId: term._id }).sort({ permitId: 1 }).lean(),
    PermitUsage.find({ termId: term._id }).lean(),
  ]);
  const usageOf = new Map(usage.map((u) => [u.permitId, u]));
  return {
    items: permits.map((p) => {
      const u = usageOf.get(p.permitId);
      return {
        ...strip(p),
        usage: u
          ? {
              daysUsed: u.daysUsed,
              termWeekdays: u.termWeekdays,
              typicalEntry: u.typicalEntry,
              typicalExit: u.typicalExit,
              lastSeen: u.lastSeen,
            }
          : null,
      };
    }),
  };
}

/** E10-S2: a term's waitlist in position order. */
export async function termWaitlist(term) {
  const items = await WaitlistEntry.find({ termId: term._id }).sort({ position: 1 }).lean();
  return { items: items.map(strip) };
}

/**
 * E10-S3: one applicant across every term — what they applied for, the outcome and reason,
 * the permit held and its use, and any waitlist place. No name and no accessibility data:
 * this view is for the admin's decisions, and the engine never reads it.
 */
export async function applicantHistory(appId) {
  const id = String(appId).toUpperCase();
  const applications = await Applicant.find({ appId: id }).lean();
  if (!applications.length) return null;
  const termIds = applications.map((a) => a.termId);
  const [terms, allocations, permits, usage, waits] = await Promise.all([
    Term.find({ _id: { $in: termIds } }).lean(),
    Allocation.find({ termId: { $in: termIds } }, { termId: 1, placements: 1 }).lean(),
    Permit.find({ appId: id }).lean(),
    PermitUsage.find({ appId: id }).lean(),
    WaitlistEntry.find({ appId: id }).lean(),
  ]);
  const by = (list) => new Map(list.map((x) => [String(x.termId), x]));
  const termOf = new Map(terms.map((t) => [String(t._id), t]));
  const allocOf = by(allocations);
  const permitOf = by(permits);
  const usageOf = by(usage);
  const waitOf = by(waits);
  const items = applications
    .map((a) => {
      const k = String(a.termId);
      const t = termOf.get(k);
      const p = allocOf.get(k)?.placements.find((x) => x.appId === id) ?? null;
      const permit = permitOf.get(k);
      const u = usageOf.get(k);
      const w = waitOf.get(k);
      return {
        termId: a.termId,
        termName: t?.name ?? '',
        termStatus: t?.status ?? '',
        startsOn: t?.startsOn ?? null,
        application: {
          type: a.type,
          homeBlock: a.homeBlock,
          vehicle: a.vehicle,
          shift: a.shift,
          arrivalTime: a.arrivalTime ?? '',
          departureTime: a.departureTime ?? '',
          prefs: a.prefs,
          activeOnCampus: a.active,
        },
        outcome: p
          ? { status: p.status, lotId: p.lotId, choiceRank: p.choiceRank, reason: p.reason }
          : null,
        permit: permit
          ? {
              permitId: permit.permitId,
              lotId: permit.lotId,
              status: permit.status,
              daysUsed: u?.daysUsed ?? null,
              termWeekdays: u?.termWeekdays ?? null,
              lastSeen: u?.lastSeen ?? null,
            }
          : null,
        waitlist: w
          ? { position: w.position, requestedLot: w.requestedLot, status: w.statusAtTermEnd }
          : null,
      };
    })
    .sort((x, y) => new Date(y.startsOn ?? 0) - new Date(x.startsOn ?? 0));
  return { appId: id, items };
}

/** Hours covered by a window such as `21:00-05:00` (crosses midnight). */
export function windowHours(span) {
  const [from, to] = span.split('-').map((t) => Number(t.slice(0, 2)));
  const hours = [];
  for (let h = from; h !== to; h = (h + 1) % 24) hours.push(h);
  return hours;
}

/**
 * E10-S7: per lot, vehicle and shift window — the planned peak against general capacity, and
 * the observed peak (highest gate count in those hours on any sampled day) against total
 * bays, since gate counts include visitors and contractors.
 */
export async function plannedVsObserved(term, config) {
  const [allocation, lots, readings] = await Promise.all([
    Allocation.findOne({ termId: term._id }, { occupancy: 1 }).lean(),
    Lot.find({ termId: term._id }).sort({ lotId: 1 }).lean(),
    OccupancyReading.find({ termId: term._id }).lean(),
  ]);
  const state = (pct) =>
    pct == null ? null : pct > 1 ? 'over' : pct >= config.riskThreshold ? 'near' : 'within';
  const days = new Set(readings.map((r) => r.date)).size;
  const rows = [];
  for (const lot of lots) {
    for (const vehicle of ['car', 'bike']) {
      const pool = allocation?.occupancy?.[lot.lotId]?.[vehicle];
      for (const w of config.windows) {
        const hours = new Set(windowHours(config.windowHours[w]));
        const daily = new Map();
        for (const r of readings) {
          if (r.lotId !== lot.lotId || r.vehicle !== vehicle || !hours.has(r.hour)) continue;
          daily.set(r.date, Math.max(daily.get(r.date) ?? 0, r.observedCount));
        }
        const maxima = [...daily.values()];
        const total = lot[vehicle].total;
        const observedPeak = maxima.length ? Math.max(...maxima) : null;
        const plannedPct = pool && pool.generalCap > 0 ? pool.load[w] / pool.generalCap : null;
        const observedPct = observedPeak != null && total > 0 ? observedPeak / total : null;
        rows.push({
          lotId: lot.lotId,
          lotName: lot.name,
          vehicle,
          window: w,
          hours: config.windowHours[w],
          planned: pool ? { load: pool.load[w], generalCap: pool.generalCap } : null,
          plannedState: state(plannedPct),
          observed:
            observedPeak == null
              ? null
              : {
                  peak: observedPeak,
                  averageDailyPeak:
                    Math.round((maxima.reduce((a, b) => a + b, 0) / maxima.length) * 10) / 10,
                  totalBays: total,
                },
          observedState: state(observedPct),
        });
      }
    }
  }
  return { days, note: PAST_OCCUPANCY_NOTE, hasAllocation: Boolean(allocation), rows };
}
