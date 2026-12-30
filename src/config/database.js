const dns = require('node:dns');
const mongoose = require('mongoose');

const URI_CREDENTIALS_PATTERN = /mongodb(?:\+srv)?:\/\/[^\s"'`]+/gi;
const SRV_HOSTNAME_PATTERN = /_mongodb\._tcp\.[a-zA-Z0-9.-]+/gi;
const ATLAS_HOSTNAME_PATTERN =
  /\b[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.mongodb\.net(?::\d+)?\b/gi;

function sanitizeDatabaseErrorMessage(message) {
  return String(message)
    .replace(URI_CREDENTIALS_PATTERN, '[REDACTED_MONGODB_URI]')
    .replace(SRV_HOSTNAME_PATTERN, '[REDACTED_MONGODB_SRV_HOST]')
    .replace(ATLAS_HOSTNAME_PATTERN, '[REDACTED_MONGODB_HOST]');
}

let listenersRegistered = false;

function registerConnectionListeners(logger) {
  if (listenersRegistered) return;

  mongoose.connection.on('connected', () => {
    logger.info('MongoDB connection established');
  });

  mongoose.connection.on('reconnected', () => {
    logger.info('MongoDB connection re-established');
  });

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB connection lost');
  });

  mongoose.connection.on('error', (error) => {
    const errorName = error instanceof Error ? error.name : 'UnknownDatabaseError';
    const safeMessage =
      error instanceof Error
        ? sanitizeDatabaseErrorMessage(error.message)
        : 'Unexpected database error';

    logger.error(
      { errorName, errorMessage: safeMessage },
      'MongoDB connection error',
    );
  });

  listenersRegistered = true;
}

function getDatabaseStatus() {
  switch (mongoose.connection.readyState) {
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    case 3:
      return 'disconnecting';
    default:
      return 'disconnected';
  }
}

function isDatabaseConnected() {
  return mongoose.connection.readyState === 1;
}

async function connectDatabase(uri, logger, options = {}) {
  mongoose.set('strictQuery', true);
  registerConnectionListeners(logger);

  if (options.dnsServers && options.dnsServers.length > 0) {
    dns.setServers([...options.dnsServers]);
    logger.info(
      { dnsServerCount: options.dnsServers.length },
      'Configured custom DNS servers for MongoDB resolution',
    );
  }

  logger.info('Connecting to MongoDB');

  try {
    await mongoose.connect(uri, {
      autoIndex: options.autoIndex ?? true,
      maxPoolSize: options.maxPoolSize ?? 15,
      minPoolSize: options.minPoolSize ?? 2,
      maxIdleTimeMS: options.maxIdleTimeMS ?? 30_000,
      connectTimeoutMS: options.connectTimeoutMS ?? 10_000,
      serverSelectionTimeoutMS: options.serverSelectionTimeoutMS ?? 5_000,
      socketTimeoutMS: options.socketTimeoutMS ?? 45_000,
    });
  } catch (error) {
    const errorName =
      error instanceof Error ? error.name : 'DatabaseConnectionError';
    const safeMessage =
      error instanceof Error
        ? sanitizeDatabaseErrorMessage(error.message)
        : 'Failed to establish MongoDB connection';

    logger.error(
      { errorName, errorMessage: safeMessage },
      'Initial MongoDB connection failed',
    );
    throw new Error(`MongoDB connection failed (${errorName}): ${safeMessage}`);
  }
}

async function disconnectDatabase(logger) {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.connection.close();
  logger.info('MongoDB connection closed cleanly');
}

module.exports = {
  sanitizeDatabaseErrorMessage,
  getDatabaseStatus,
  isDatabaseConnected,
  connectDatabase,
  disconnectDatabase,
};
