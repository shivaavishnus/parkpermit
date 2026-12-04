import mongoose from 'mongoose';

const placementSchema = new mongoose.Schema(
  {
    appId: { type: String, required: true },
    lotId: { type: String, default: null },
    bayType: { type: String, required: true },
    status: { type: String, required: true },
    choiceRank: { type: Number, default: null },
    flags: { type: [String], default: [] },
    reason: { type: String, default: '' },
    unmet: { type: mongoose.Schema.Types.Mixed, default: [] },
    resolved: { type: Boolean, default: false },
    byAdmin: { type: Boolean, default: false },
    decision: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { _id: false },
);

const allocationSchema = new mongoose.Schema(
  {
    termId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Term', unique: true },
    status: { type: String, required: true, default: 'proposed', enum: ['proposed', 'finalized'] },
    configSnapshot: { type: mongoose.Schema.Types.Mixed, required: true },
    placements: { type: [placementSchema], default: [] },
    occupancy: { type: mongoose.Schema.Types.Mixed, default: {} },
    /** Keyed by lotId: `{ approved, approvedAt, overrideReason }`. Set by E7; defaulted here. */
    approvals: { type: mongoose.Schema.Types.Mixed, default: {} },
    summary: { type: mongoose.Schema.Types.Mixed, default: {} },
    runAt: { type: Date, required: true },
    finalizedAt: { type: Date, default: null },
    version: { type: Number, required: true, default: 1 },
  },
  { timestamps: true },
);

export const Allocation =
  mongoose.models.Allocation ?? mongoose.model('Allocation', allocationSchema);
