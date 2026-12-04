import { AuditEvent } from '../models/AuditEvent.js';
import { ruleBlocked } from '../errors.js';

/** E7-S3: one audit event per change (upload, run, move, override, decision, approve, finalize). */
export function recordEvent(term, action, fields = {}) {
  return AuditEvent.create({
    termId: term._id,
    action,
    appId: fields.appId ?? null,
    lotId: fields.lotId ?? null,
    before: fields.before ?? null,
    after: fields.after ?? null,
    note: fields.note ?? '',
    overrideReason: fields.overrideReason ?? null,
    at: new Date(),
  });
}

/** Newest first, optionally filtered by action prefix (`move`, `decision`, …). */
export async function listAudit(term, { action, limit = 500 } = {}) {
  const filter = { termId: term._id };
  if (action) filter.action = { $regex: `^${action.replace(/[^a-z_:]/gi, '')}` };
  const events = await AuditEvent.find(filter).sort({ at: -1, _id: -1 }).limit(limit).lean();
  return {
    count: events.length,
    items: events.map((e) => ({
      id: e._id,
      action: e.action,
      appId: e.appId,
      lotId: e.lotId ?? null,
      before: e.before,
      after: e.after,
      note: e.note,
      overrideReason: e.overrideReason ?? null,
      undone: e.undone ?? false,
      at: e.at,
    })),
  };
}

/** A finalized term is read-only (E7-S2). */
export function assertEditable(term) {
  if (term.status === 'finalized') throw ruleBlocked('This term is finalized and read-only.');
}
