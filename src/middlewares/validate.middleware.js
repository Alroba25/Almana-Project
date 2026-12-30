const { ApiError } = require('../utils/ApiError');

function mapZodIssues(source, issues) {
  return issues.map((issue) => {
    const pathParts = issue.path.map((segment) => String(segment));
    const field =
      pathParts.length > 0 ? `${source}.${pathParts.join('.')}` : source;

    return {
      field,
      message: issue.message,
      code: issue.code,
    };
  });
}

/**
 * Validates incoming request `params`, `query`, and `body` using Zod schemas.
 * Stores parsed values on `req.validated` so Express 5's read-only `req.query`
 * getter is never mutated directly.
 */
function validateRequest(schemas) {
  return (req, _res, next) => {
    const errors = [];
    const validated = { ...(req.validated || {}) };

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        errors.push(...mapZodIssues('params', result.error.issues));
      } else {
        validated.params = result.data;
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        errors.push(...mapZodIssues('query', result.error.issues));
      } else {
        validated.query = result.data;
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        errors.push(...mapZodIssues('body', result.error.issues));
      } else {
        validated.body = result.data;
        req.body = result.data;
      }
    }

    if (errors.length > 0) {
      next(ApiError.validation('Request validation failed', errors));
      return;
    }

    req.validated = validated;
    next();
  };
}

module.exports = { validateRequest };
