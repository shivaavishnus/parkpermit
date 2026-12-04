import mongoose from 'mongoose';

/**
 * Previous-term and campus-wide records loaded from the synthetic two-term dataset
 * (`npm run seed:two-terms -w server`). They are context for the admin, never inputs to the
 * engine: the engine reads only the fields listed in CLAUDE.md rule 4.
 */
const { Schema } = mongoose;
const model = (name, schema) => mongoose.models[name] ?? mongoose.model(name, schema);

/**
 * Accessibility permit records, without medical details (only who holds a permit and when it
 * is valid). Used for one purpose: confirming an applicant's accessibility permit.
 */
const accessibilityRecordSchema = new Schema({
  recordId: { type: String, required: true, unique: true },
  appId: { type: String, required: true, index: true },
  permitType: { type: String, required: true },
  validFrom: { type: String, required: true },
  validUntil: { type: String, required: true },
  issuedBy: { type: String, required: true },
});
export const AccessibilityRecord = model('AccessibilityRecord', accessibilityRecordSchema);

/** Permits issued in a term (past permit use, part 1). */
const permitSchema = new Schema({
  termId: { type: Schema.Types.ObjectId, required: true, ref: 'Term' },
  permitId: { type: String, required: true },
  appId: { type: String, required: true },
  lotId: { type: String, required: true },
  vehicle: { type: String, required: true },
  bayType: { type: String, required: true, enum: ['general', 'accessible'] },
  validFrom: { type: String, default: '' },
  validTo: { type: String, default: '' },
  status: { type: String, required: true, enum: ['active', 'cancelled'] },
  /** `finalize` when the app created it, `import` when loaded from records. */
  source: { type: String, default: 'import' },
  cancelledAt: { type: Date, default: null },
  cancelNote: { type: String, default: '' },
});
permitSchema.index({ termId: 1, permitId: 1 }, { unique: true });
permitSchema.index({ termId: 1, appId: 1 });
export const Permit = model('Permit', permitSchema);

/** How each permit was used over the term (past permit use, part 2). */
const permitUsageSchema = new Schema({
  termId: { type: Schema.Types.ObjectId, required: true, ref: 'Term' },
  permitId: { type: String, required: true },
  appId: { type: String, required: true },
  lotId: { type: String, required: true },
  termWeekdays: { type: Number, required: true },
  daysUsed: { type: Number, required: true },
  typicalEntry: { type: String, default: '' },
  typicalExit: { type: String, default: '' },
  lastSeen: { type: String, default: '' },
});
permitUsageSchema.index({ termId: 1, permitId: 1 }, { unique: true });
export const PermitUsage = model('PermitUsage', permitUsageSchema);

/**
 * Observed gate counts by hour. They include visitors and contractors, so they are context
 * only and never used in capacity math (CLAUDE.md allocation rules).
 */
const occupancyReadingSchema = new Schema({
  termId: { type: Schema.Types.ObjectId, required: true, ref: 'Term' },
  date: { type: String, required: true },
  lotId: { type: String, required: true },
  vehicle: { type: String, required: true },
  hour: { type: Number, required: true, min: 0, max: 23 },
  observedCount: { type: Number, required: true },
  counter: { type: String, default: 'gate' },
  countIncludes: { type: String, required: true },
});
occupancyReadingSchema.index(
  { termId: 1, lotId: 1, vehicle: 1, date: 1, hour: 1 },
  { unique: true },
);
export const OccupancyReading = model('OccupancyReading', occupancyReadingSchema);

/** Waitlist carried over from a previous term. */
const waitlistEntrySchema = new Schema({
  termId: { type: Schema.Types.ObjectId, required: true, ref: 'Term' },
  position: { type: Number, required: true },
  appId: { type: String, required: true },
  requestedLot: { type: String, required: true },
  vehicle: { type: String, required: true },
  addedOn: { type: String, required: true },
  reason: { type: String, required: true },
  statusAtTermEnd: { type: String, required: true },
  source: { type: String, default: 'import' },
});
waitlistEntrySchema.index({ termId: 1, appId: 1 }, { unique: true });
export const WaitlistEntry = model('WaitlistEntry', waitlistEntrySchema);

/** Campus rules on priority and permit limits, as published (one document per version). */
const campusRulesSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    rules: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);
export const CampusRules = model('CampusRules', campusRulesSchema);

/** One run of an import or feed, for the Data sources page (E10-S6). */
const importRunSchema = new Schema({
  source: { type: String, required: true, enum: ['gate-counts', 'accessibility-records'] },
  via: { type: String, required: true, enum: ['admin', 'feed', 'seed'] },
  at: { type: Date, required: true },
  rowsRead: { type: Number, required: true },
  stored: { type: Number, required: true },
  rejected: { type: Number, required: true },
  problems: { type: [Schema.Types.Mixed], default: [] },
  droppedColumns: { type: [String], default: [] },
});
importRunSchema.index({ source: 1, at: -1 });
export const ImportRun = model('ImportRun', importRunSchema);
