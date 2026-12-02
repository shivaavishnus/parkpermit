import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, SESSION_COOKIE } from '../middleware/requireAuth.js';
import { loginRateLimit } from '../middleware/rateLimit.js';
import { env } from '../config/env.js';
import { unauthorized } from '../errors.js';

export const authRouter = Router();

const SESSION_MAX_AGE_MS = 8 * 60 * 60 * 1000;
const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

function setSessionCookie(res, user) {
  const token = jwt.sign({ sub: String(user._id), email: user.email }, env.jwtSecret, {
    expiresIn: '8h',
  });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.nodeEnv === 'production',
    maxAge: SESSION_MAX_AGE_MS,
  });
}

/** Valid credentials set a session cookie; invalid ones get one generic error either way. */
authRouter.post('/login', loginRateLimit, validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() });
    const ok = user && (await bcrypt.compare(password, user.passwordHash));
    if (!ok) return next(unauthorized('Invalid email or password.'));
    user.lastLoginAt = new Date();
    await user.save();
    setSessionCookie(res, user);
    res.json({ email: user.email, role: user.role });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', requireAuth, (req, res) => {
  res.clearCookie(SESSION_COOKIE);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.user.sub);
    if (!user) return next(unauthorized());
    res.json({ email: user.email, role: user.role });
  } catch (err) {
    next(err);
  }
});
