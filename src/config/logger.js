const pino = require('pino');
const { getEnv } = require('./env');

const SENSITIVE_FIELDS = [
  'password',
  'passwordHash',
  'token',
  'secret',
  'jwt',
  'cookie',
  'authorization',
  'apiKey',
  'mongodbUri',
  'MONGODB_URI',
  'JWT_ACCESS_SECRET',
  'GEMINI_API_KEY',
  'GEMINI_TTS_API_KEY',
  'OPENAI_API_KEY',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
  'api_secret',
];

const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers["x-goog-api-key"]',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  ...SENSITIVE_FIELDS.flatMap((field) => [field, `*.${field}`, `*.*.${field}`]),
];

function resolvePrettyTransport() {
  try {
    require.resolve('pino-pretty');
    return {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
      },
    };
  } catch {
    return undefined;
  }
}

function createLogger(config, destination) {
  const options = {
    level: config.LOG_LEVEL,
    base: { service: 'smartmed-qr-backend' },
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  };

  if (!destination && config.NODE_ENV === 'development') {
    const prettyTransport = resolvePrettyTransport();
    if (prettyTransport) {
      options.transport = prettyTransport;
    }
  }

  return destination ? pino(options, destination) : pino(options);
}

let sharedLogger = null;

function getLogger() {
  if (!sharedLogger) {
    sharedLogger = createLogger(getEnv());
  }
  return sharedLogger;
}

module.exports = {
  REDACT_PATHS,
  createLogger,
  getLogger,
};
