import mongoose from 'mongoose';

const termSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    /** Stable key for seeded terms (e.g. `2027-spring`); unset for terms the admin creates. */
    code: { type: String },
    status: {
      type: String,
      required: true,
      default: 'draft',
      enum: ['draft', 'uploaded', 'allocated', 'finalized'],
    },
    startsOn: { type: Date, default: null },
    endsOn: { type: Date, default: null },
    uploadSummary: { type: mongoose.Schema.Types.Mixed, default: null },
    finalizedAt: { type: Date, default: null },
    /** The term this one was started from (E10-S5). */
    previousTermId: { type: mongoose.Schema.Types.ObjectId, ref: 'Term', default: null },
    /** Set when lots are edited; a proposal run before this is stale (E10-S4). */
    lotsChangedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// Unique only among seeded terms; admin-created terms have no code.
termSchema.index(
  { code: 1 },
  { unique: true, partialFilterExpression: { code: { $type: 'string' } } },
);

export const Term = mongoose.models.Term ?? mongoose.model('Term', termSchema);
