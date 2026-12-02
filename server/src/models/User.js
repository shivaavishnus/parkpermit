import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, required: true, default: 'admin' },
  lastLoginAt: { type: Date, default: null },
});

export const User = mongoose.models.User ?? mongoose.model('User', userSchema);
