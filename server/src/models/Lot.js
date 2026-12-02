import mongoose from 'mongoose';

const poolSpecSchema = new mongoose.Schema(
  { total: Number, accessible: Number, visitor: Number, reserved: Number },
  { _id: false },
);

const lotSchema = new mongoose.Schema({
  termId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Term' },
  lotId: { type: String, required: true },
  name: { type: String, required: true },
  block: { type: String, required: true },
  car: { type: poolSpecSchema, required: true },
  bike: { type: poolSpecSchema, required: true },
  distances: { type: mongoose.Schema.Types.Mixed, default: {} },
  pastPeakCount: { type: Number, default: null },
});
lotSchema.index({ termId: 1, lotId: 1 }, { unique: true });

export const Lot = mongoose.models.Lot ?? mongoose.model('Lot', lotSchema);
