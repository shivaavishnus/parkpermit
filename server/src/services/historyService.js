import { Term } from '../models/Term.js';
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
