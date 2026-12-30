const { ApiError } = require('../utils/ApiError');

function createCorsOptions(config) {
  const allowedOrigins = new Set(config.ALLOWED_ORIGINS);

  return {
    origin(origin, callback) {
      // Allow requests without an Origin header (health checks, Postman, native mobile scanners).
      if (!origin) {
        callback(null, true);
        return;
      }

      if (allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(ApiError.forbidden('Origin is not allowed by CORS policy'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Request-Id',
      'X-Requested-With',
    ],
    exposedHeaders: ['X-Request-Id'],
    maxAge: 600,
    optionsSuccessStatus: 204,
  };
}

module.exports = { createCorsOptions };
