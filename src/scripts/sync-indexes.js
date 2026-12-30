const { connectDatabase, disconnectDatabase } = require('../config/database');
const { EnvValidationError, loadEnv } = require('../config/env');
const { createLogger } = require('../config/logger');
const { Admin } = require('../models/Admin');
const { Feedback } = require('../models/Feedback');
const { Medicine } = require('../models/Medicine');
const { ScanEvent } = require('../models/ScanEvent');

function getRegisteredIndexableModels() {
  return [Admin, Medicine, ScanEvent, Feedback];
}

async function ensureDatabaseIndexes(
  logger,
  models = getRegisteredIndexableModels(),
) {
  const synchronized = [];

  for (const model of models) {
    await model.createIndexes();
    synchronized.push(model.modelName);
    logger.info(
      { model: model.modelName },
      'Database indexes ensured (non-destructive)',
    );
  }

  return synchronized;
}

async function runSyncIndexesCli() {
  let env;
  try {
    env = loadEnv();
  } catch (error) {
    const message =
      error instanceof EnvValidationError
        ? error.message
        : 'Failed to load environment configuration';
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
    return;
  }

  const logger = createLogger(env);

  try {
    await connectDatabase(env.MONGODB_URI, logger, {
      autoIndex: false,
      dnsServers: env.MONGODB_DNS_SERVERS,
    });

    const synced = await ensureDatabaseIndexes(logger);
    process.stdout.write(
      `Database indexes ensured successfully for models: ${synced.join(', ')}\n`,
    );
  } catch (error) {
    const safeMessage =
      error instanceof Error ? error.message : 'Unexpected index sync error';
    process.stderr.write(`Index synchronization failed: ${safeMessage}\n`);
    process.exitCode = 1;
  } finally {
    try {
      await disconnectDatabase(logger);
    } catch {
      // Ignore secondary cleanup failure
    }
  }
}

if (require.main === module) {
  void runSyncIndexesCli();
}

module.exports = {
  getRegisteredIndexableModels,
  ensureDatabaseIndexes,
  runSyncIndexesCli,
};
