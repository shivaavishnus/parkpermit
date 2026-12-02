/**
 * Thrown by routes/services and turned into `{ error: { code, message, details? } }`
 * by middleware/errorHandler.js. Codes per CLAUDE.md: VALIDATION, UNAUTHORIZED,
 * CONFLICT_VERSION, RULE_BLOCKED, NOT_FOUND, plus RATE_LIMITED for throttled endpoints.
 */
export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const unauthorized = (message = 'Authentication required.') =>
  new ApiError(401, 'UNAUTHORIZED', message);

export const validationError = (message, details) =>
  new ApiError(400, 'VALIDATION', message, details);

export const notFound = (message = 'Not found.') => new ApiError(404, 'NOT_FOUND', message);

export const ruleBlocked = (message, details) =>
  new ApiError(409, 'RULE_BLOCKED', message, details);

export const conflictVersion = (
  message = 'This proposal has changed since you loaded it. Reload and try again.',
  details,
) => new ApiError(409, 'CONFLICT_VERSION', message, details);

export const rateLimited = (message = 'Too many attempts. Try again later.') =>
  new ApiError(429, 'RATE_LIMITED', message);
