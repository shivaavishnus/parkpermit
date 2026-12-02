import { validationError } from '../errors.js';

/** Validates `req[part]` against a zod schema; replaces it with the parsed value on success. */
export function validate(schema, part = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      return next(validationError('Invalid request.', result.error.flatten()));
    }
    req[part] = result.data;
    next();
  };
}
