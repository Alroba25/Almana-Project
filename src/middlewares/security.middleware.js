const { ApiError } = require('../utils/ApiError');

const MAX_OBJECT_DEPTH = 10;
const PROTOTYPE_POLLUTION_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
]);
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function findUnsafeKeyViolation(value, depth = 0) {
  if (depth > MAX_OBJECT_DEPTH) {
    return { code: 'MAX_DEPTH_EXCEEDED', reason: 'Request payload is nested too deeply' };
  }

  if (value === null || typeof value !== 'object') {
    return null;
  }

  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const nested = findUnsafeKeyViolation(value[i], depth + 1);
      if (nested) return nested;
    }
    return null;
  }

  for (const key of Object.keys(value)) {
    if (PROTOTYPE_POLLUTION_KEYS.has(key)) {
      return {
        code: 'PROTOTYPE_POLLUTION_KEY',
        reason: 'Request contains a forbidden property name',
      };
    }

    if (key.startsWith('$')) {
      return {
        code: 'UNSAFE_OPERATOR_KEY',
        reason: 'Request contains a prohibited operator key',
      };
    }

    const nested = findUnsafeKeyViolation(value[key], depth + 1);
    if (nested) return nested;
  }

  return null;
}

/**
 * Defense-in-depth middleware rejecting MongoDB operator keys (`$...`),
 * prototype-pollution keys (`__proto__`, `constructor`, `prototype`), and
 * excessively nested JSON payloads before route handlers execute.
 */
function sanitizeRequestPayloadMiddleware(req, _res, next) {
  for (const target of [req.body, req.query]) {
    if (target && typeof target === 'object') {
      const violation = findUnsafeKeyViolation(target);
      if (violation) {
        next(
          ApiError.badRequest(violation.reason, [
            { code: violation.code, message: violation.reason },
          ]),
        );
        return;
      }
    }
  }

  next();
}

function parseHeaderOrigin(rawValue) {
  const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;
  if (typeof value !== 'string' || value.trim().length === 0) {
    return null;
  }
  try {
    return new URL(value.trim()).origin;
  } catch {
    return 'INVALID_ORIGIN';
  }
}

/**
 * CSRF protection for cookie-authenticated Admin state-changing requests.
 * Verifies browser `Origin`, `Referer`, and `Sec-Fetch-Site` headers against
 * the configured CORS origin allowlist while remaining compatible with
 * non-browser HTTP clients (health probes, CLI tools, automated tests).
 */
function createAdminCsrfProtectionMiddleware(config) {
  const allowedOrigins = new Set(config.ALLOWED_ORIGINS || []);

  return (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');

    if (!STATE_CHANGING_METHODS.has(req.method)) {
      next();
      return;
    }

    const originHeader = req.headers.origin;
    if (originHeader !== undefined) {
      const parsedOrigin = parseHeaderOrigin(originHeader);
      if (!parsedOrigin || !allowedOrigins.has(parsedOrigin)) {
        next(
          ApiError.forbidden('Request origin is not permitted', [
            { code: 'CSRF_ORIGIN_MISMATCH' },
          ]),
        );
        return;
      }
      next();
      return;
    }

    const refererHeader = req.headers.referer;
    if (refererHeader !== undefined) {
      const parsedRefererOrigin = parseHeaderOrigin(refererHeader);
      if (!parsedRefererOrigin || !allowedOrigins.has(parsedRefererOrigin)) {
        next(
          ApiError.forbidden('Request referer is not permitted', [
            { code: 'CSRF_REFERER_MISMATCH' },
          ]),
        );
        return;
      }
      next();
      return;
    }

    const secFetchSite = req.headers['sec-fetch-site'];
    const fetchSite = Array.isArray(secFetchSite) ? secFetchSite[0] : secFetchSite;
    if (typeof fetchSite === 'string' && fetchSite.toLowerCase() === 'cross-site') {
      next(
        ApiError.forbidden('Cross-site state-changing request blocked', [
          { code: 'CSRF_CROSS_SITE_BLOCKED' },
        ]),
      );
      return;
    }

    next();
  };
}

module.exports = {
  MAX_OBJECT_DEPTH,
  findUnsafeKeyViolation,
  sanitizeRequestPayloadMiddleware,
  createAdminCsrfProtectionMiddleware,
};
