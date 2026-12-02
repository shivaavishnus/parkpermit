import mongoose from 'mongoose';

const termSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    status: {
      type: String,
      required: true,
      default: 'draft',
      enum: ['draft', 'uploaded', 'allocated', 'finalized'],
    },
    startsOn: { type: Date, default: null },
    endsOn: { type: Date, default: null },
    uploadSummary: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

export const Term = mongoose.models.Term ?? mongoose.model('Term', termSchema);
