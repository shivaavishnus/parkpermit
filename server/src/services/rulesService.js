import { isDeepStrictEqual } from 'node:util';
import { Allocation } from '../models/Allocation.js';
import { Term } from '../models/Term.js';
import { CampusRules } from '../models/History.js';

/** E10-S8: the rules in force, the published campus rules, and which rules each term ran with. */
export async function campusRules(config) {
  const [published, allocations] = await Promise.all([
    CampusRules.findOne().sort({ updatedAt: -1 }).lean(),
    Allocation.find({}, { termId: 1, runAt: 1, configSnapshot: 1 }).lean(),
  ]);
  const terms = await Term.find(
    { _id: { $in: allocations.map((a) => a.termId) } },
    { name: 1 },
  ).lean();
  const nameOf = new Map(terms.map((t) => [String(t._id), t.name]));
  const current = JSON.parse(JSON.stringify(config));
  return {
    current,
    published: published?.rules ?? null,
    terms: allocations
      .map((a) => ({
        termId: a.termId,
        termName: nameOf.get(String(a.termId)) ?? '',
        runAt: a.runAt,
        sameAsCurrent: isDeepStrictEqual(a.configSnapshot, current),
      }))
      .sort((x, y) => new Date(y.runAt) - new Date(x.runAt)),
  };
}
