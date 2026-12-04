import { ingest } from '../ingest/index.js';
import { Lot } from '../models/Lot.js';
import { Applicant } from '../models/Applicant.js';
import { Allocation } from '../models/Allocation.js';
import { ApiError } from '../errors.js';
import { assertEditable, recordEvent } from './auditService.js';
import { lotsToCsv } from './lotService.js';

/**
 * Validate and (if clean) persist one term's CSV upload.
 * Blocking errors never touch the database (E2-S2-T2: gate allocation on blocking errors).
 * A term that already has data requires `confirm: true`, which replaces its lots/applicants
 * and clears any existing allocation proposal (E2-S1-T2).
 */
export async function ingestTermUpload({ term, applicationsCsv, lotsCsv, confirm }) {
  assertEditable(term);
  // E10-S4: lots.csv is optional once the term has lots (copied or edited in the app).
  let lotsText = lotsCsv;
  let lotsFrom = 'upload';
  if (!lotsText) {
    const existing = await Lot.find({ termId: term._id }).sort({ lotId: 1 }).lean();
    if (!existing.length) {
      throw new ApiError(400, 'VALIDATION', 'This term has no lots yet; upload lots.csv too.');
    }
    lotsText = lotsToCsv(existing);
    lotsFrom = 'term';
  }
  const result = ingest({ applicationsCsv, lotsCsv: lotsText });
  const report = {
    lotsFrom,
    errors: result.errors,
    warnings: result.warnings,
    summary: result.summary,
    canAllocate: result.errors.length === 0,
  };
  if (result.errors.length > 0) return report;

  const isReplacement = term.status !== 'draft';
  if (isReplacement && !confirm) {
    throw new ApiError(
      409,
      'RULE_BLOCKED',
      "Re-uploading replaces this term's data and clears its proposal; confirm to continue.",
      { requiresConfirmation: true },
    );
  }

  await Lot.deleteMany({ termId: term._id });
  await Applicant.deleteMany({ termId: term._id });
  await Allocation.deleteMany({ termId: term._id });

  await Lot.insertMany(result.lots.map((l) => ({ termId: term._id, ...l })));
  await Applicant.insertMany(result.applicants.map((a) => ({ termId: term._id, ...a })));

  term.status = 'uploaded';
  term.lotsChangedAt = null;
  term.uploadSummary = report.summary;
  await term.save();
  await recordEvent(term, isReplacement ? 'upload:replace' : 'upload', {
    after: { summary: report.summary, warnings: report.warnings.length },
  });

  return report;
}
