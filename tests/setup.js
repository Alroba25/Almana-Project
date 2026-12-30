const { resetEnvCache } = require('../src/config/env');

// Isolated test-only environment values (never used in production)
process.env.NODE_ENV = 'test';
process.env.PORT = '5001';
process.env.API_PREFIX = '/api/v1';
process.env.CLIENT_URL = 'http://localhost:3000,http://localhost:5173';
process.env.PUBLIC_APP_URL = 'http://localhost:3000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/smartmed_qr_test';
process.env.JWT_ACCESS_SECRET =
  'test_only_access_secret_value_not_for_production_123456';
process.env.JWT_ACCESS_EXPIRES_IN = '1d';
process.env.COOKIE_SECURE = 'false';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.LOG_LEVEL = 'silent';
process.env.RATE_LIMIT_WINDOW_MS = '60000';
process.env.RATE_LIMIT_MAX_REQUESTS = '200';
process.env.TRUST_PROXY = 'false';

resetEnvCache();
