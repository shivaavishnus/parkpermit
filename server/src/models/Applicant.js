import mongoose from 'mongoose';

const applicantSchema = new mongoose.Schema({
  termId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: 'Term' },
  appId: { type: String, required: true },
  name: { type: String, default: '' },
  type: { type: String, required: true },
  homeBlock: { type: String, required: true },
  vehicle: { type: String, required: true },
  shift: { type: String, required: true },
  shiftRaw: { type: String, default: '' },
  /** Typical hours as given (`HH:MM` or `varies`); shown to the admin, never read by the engine. */
  arrivalTime: { type: String, default: '' },
  departureTime: { type: String, default: '' },
  windows: { type: [String], default: [] },
  prefs: { type: [String], default: [] },
  accessibility: { type: Boolean, default: false },
  active: { type: Boolean, default: true },
  dataFlags: { type: [String], default: [] },
});
applicantSchema.index({ termId: 1, appId: 1 }, { unique: true });

export const Applicant = mongoose.models.Applicant ?? mongoose.model('Applicant', applicantSchema);
