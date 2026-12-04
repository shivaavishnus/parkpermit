import mongoose from 'mongoose';

const auditEventSchema = new mongoose.Schema({
  termId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Term' },
  action: { type: String, required: true },
  appId: { type: String, default: null },
  before: { type: mongoose.Schema.Types.Mixed, default: null },
  after: { type: mongoose.Schema.Types.Mixed, default: null },
  note: { type: String, default: '' },
  /** Set when the admin recorded a reason to exceed 100% of general capacity. */
  overrideReason: { type: String, default: null },
  lotId: { type: String, default: null },
  at: { type: Date, required: true, default: Date.now },
  /** True once an `undo` event has restored a `move` event's `before` state (E6-S3). */
  undone: { type: Boolean, default: false },
});
auditEventSchema.index({ termId: 1, at: 1 });

export const AuditEvent =
  mongoose.models.AuditEvent ?? mongoose.model('AuditEvent', auditEventSchema);
