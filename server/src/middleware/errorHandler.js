import { ApiError } from '../errors.js';
import { RuleViolation } from '../engine/checks.js';

/** Express error-handling middleware: formats every error as `{ error: { code, message, details? } }`. */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }
  if (err instanceof RuleViolation) {
    return res.status(409).json({
      error: {
        code: 'RULE_BLOCKED',
        message: err.violations.join('; '),
        details: { violations: err.violations },
      },
    });
  }
  if (err.name === 'MulterError') {
    return res.status(400).json({ error: { code: 'VALIDATION', message: err.message } });
  }
  console.error(err);
  return res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong.' } });
}
