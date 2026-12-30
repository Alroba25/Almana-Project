const http = require('node:http');
const { createApp } = require('./app');
const { connectDatabase, disconnectDatabase } = require('./config/database');
const { EnvValidationError, loadEnv } = require('./config/env');
const { createLogger } = require('./config/logger');
const { warmDummyPasswordHash } = require('./utils/password');

const SHUTDOWN_TIMEOUT_MS = 10_000;

function listenOnPort(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening);
      reject(error);
    };

    const onListening = () => {
      server.off('error', onError);
      resolve();
    };

    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port);
  });
}

function closeHttpServer(server) {
  return new Promise((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }
      resolve();
    });
  });
}

async function startServer() {
  let env;
  try {
    env = loadEnv();
  } catch (error) {
    const message =
      error instanceof EnvValidationError
        ? error.message
        : 'Failed to load environment configuration';
    process.stderr.write(`${message}\n`);
    process.exit(1);
  }

  const logger = createLogger(env);
  let server = null;
  let isShuttingDown = false;

  const shutdown = async (signal, exitCode) => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    logger.info({ signal }, 'Graceful shutdown initiated');

    const forceExitTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing process exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExitTimer.unref();

    let finalExitCode = exitCode;

    try {
      if (server && server.listening) {
        await closeHttpServer(server);
        logger.info('HTTP server stopped accepting new connections');
      }
    } catch (error) {
      logger.error({ err: error }, 'Error while closing HTTP server');
      finalExitCode = 1;
    }

    try {
      await disconnectDatabase(logger);
    } catch (error) {
      logger.error({ err: error }, 'Error while closing MongoDB connection');
      finalExitCode = 1;
    }

    clearTimeout(forceExitTimer);
    logger.info({ exitCode: finalExitCode }, 'Shutdown complete');
    process.exit(finalExitCode);
  };

  process.on('SIGINT', () => {
    void shutdown('SIGINT', 0);
  });

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM', 0);
  });

  process.on('unhandledRejection', (reason) => {
    logger.fatal(
      { err: reason instanceof Error ? reason : undefined },
      'Unhandled promise rejection detected',
    );
    void shutdown('unhandledRejection', 1);
  });

  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Uncaught exception detected');
    void shutdown('uncaughtException', 1);
  });

  try {
    await connectDatabase(env.MONGODB_URI, logger, {
      autoIndex: env.NODE_ENV !== 'production',
      dnsServers: env.MONGODB_DNS_SERVERS,
    });
    await warmDummyPasswordHash();

    const app = createApp({
      config: env,
      logger,
      isShuttingDown: () => isShuttingDown,
    });
    server = http.createServer(app);
    server.keepAliveTimeout = 65_000;
    server.headersTimeout = 66_000;
    server.requestTimeout = 60_000;
    await listenOnPort(server, env.PORT);

    logger.info(
      {
        port: env.PORT,
        environment: env.NODE_ENV,
        apiPrefix: env.API_PREFIX,
      },
      'SmartMed QR backend server is listening',
    );

    return server;
  } catch (error) {
    logger.fatal(
      { err: error instanceof Error ? error : undefined },
      'Server startup failed',
    );
    try {
      await disconnectDatabase(logger);
    } catch {
      // Ignore secondary cleanup failure during startup abort
    }
    process.exit(1);
  }
}

if (require.main === module) {
  void startServer();
}

module.exports = { startServer };
