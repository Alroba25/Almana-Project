const { rateLimit } = require('express-rate-limit');
const { sendError } = require('../utils/response');

function createRateLimiter(options) {
  const errorMessage =
    options.message ?? 'Too many requests, please try again later';

  const config = {
    windowMs: options.windowMs,
    limit: options.max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: options.skipSuccessfulRequests ?? false,
    handler(_req, res) {
      sendError(res, {
        statusCode: 429,
        message: errorMessage,
        errors: [{ code: 'RATE_LIMIT_EXCEEDED', message: errorMessage }],
      });
    },
  };

  if (options.keyGenerator) {
    config.keyGenerator = options.keyGenerator;
  }

  if (options.validate !== undefined) {
    config.validate = options.validate;
  }

  return rateLimit(config);
}

function createGlobalRateLimiter(config) {
  return createRateLimiter({
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    max: config.RATE_LIMIT_MAX_REQUESTS,
  });
}

module.exports = {
  createRateLimiter,
  createGlobalRateLimiter,
};
