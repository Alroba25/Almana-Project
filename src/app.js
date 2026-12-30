const cookieParser = require('cookie-parser');
const cors = require('cors');
const express = require('express');
const helmet = require('helmet');
const { createCorsOptions } = require('./config/cors');
const { getEnv } = require('./config/env');
const { createLogger } = require('./config/logger');
const { createErrorMiddleware } = require('./middlewares/error.middleware');
const { notFoundMiddleware } = require('./middlewares/not-found.middleware');
const { createGlobalRateLimiter } = require('./middlewares/rate-limit.middleware');
const {
  createRequestLoggerMiddleware,
} = require('./middlewares/request-logger.middleware');
const {
  sanitizeRequestPayloadMiddleware,
} = require('./middlewares/security.middleware');
const { createApiRouter } = require('./routes');

const JSON_BODY_LIMIT = '100kb';
const URLENCODED_BODY_LIMIT = '100kb';

function createApp(options = {}) {
  const config = options.config ?? getEnv();
  const logger = options.logger ?? createLogger(config);

  const app = express();

  app.disable('x-powered-by');
  if (config.TRUST_PROXY !== false) {
    app.set('trust proxy', config.TRUST_PROXY);
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      referrerPolicy: { policy: 'no-referrer' },
      hsts:
        config.NODE_ENV === 'production'
          ? { maxAge: 31_536_000, includeSubDomains: true }
          : false,
    }),
  );
  app.use(createRequestLoggerMiddleware(logger));
  app.use(cors(createCorsOptions(config)));
  app.use(createGlobalRateLimiter(config));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));
  app.use(express.urlencoded({ extended: true, limit: URLENCODED_BODY_LIMIT }));
  app.use(sanitizeRequestPayloadMiddleware);
  app.use(cookieParser());

  app.use(
    config.API_PREFIX,
    createApiRouter(config, {
      logger,
      deps: options.deps,
      authRateLimits: options.authRateLimits,
      feedbackRateLimits: options.feedbackRateLimits,
      medicineRateLimits: options.medicineRateLimits,
      isShuttingDown: options.isShuttingDown,
    }),
  );

  if (options.registerTestRoutes) {
    options.registerTestRoutes(app);
  }

  app.use(notFoundMiddleware);
  app.use(createErrorMiddleware({ nodeEnv: config.NODE_ENV, logger }));

  return app;
}

module.exports = { createApp };
