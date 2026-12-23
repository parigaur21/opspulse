import { ApiError } from '../utils/ApiError.js';

/**
 * Validates req.body / req.query / req.params against Zod schemas.
 * Parsed (trimmed, coerced, defaulted) values are stored on req.valid so
 * controllers only ever work with clean data.
 *
 * Usage: validate({ body: createIncidentSchema, query: listQuerySchema })
 */
export function validate(schemas) {
  return (req, _res, next) => {
    req.valid = {};
    const details = [];

    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (result.success) {
        req.valid[part] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({ field: issue.path.join('.') || part, message: issue.message });
        }
      }
    }

    if (details.length) throw ApiError.badRequest('Validation failed', details);
    next();
  };
}
