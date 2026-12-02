import mongoose from 'mongoose';

const auditEventSchema = new mongoose.Schema({
  termId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Term' },
  action: { type: String, required: true },
  appId: { type: String, default: null },
  before: { type: mongoose.Schema.Types.Mixed, default: null },
  after: { type: mongoose.Schema.Types.Mixed, default: null },
  note: { type: String, default: '' },
  at: { type: Date, required: true, default: Date.now },
});
auditEventSchema.index({ termId: 1, at: 1 });

export const AuditEvent =
  mongoose.models.AuditEvent ?? mongoose.model('AuditEvent', auditEventSchema);
