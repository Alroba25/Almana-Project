const { createInterface } = require('node:readline/promises');
const { Writable } = require('node:stream');
const { connectDatabase, disconnectDatabase } = require('../config/database');
const { EnvValidationError, loadEnv } = require('../config/env');
const { createLogger } = require('../config/logger');
const { Admin, toSafeAdmin } = require('../models/Admin');
const { hashPassword } = require('../utils/password');
const { provisionAdminSchema } = require('../validators/admin-auth.validator');

async function promptMaskedSecret(promptText) {
  if (!process.stdin.isTTY) {
    throw new Error(
      'Cannot interactively prompt for password in a non-TTY terminal. Set ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD environment variables instead.',
    );
  }

  let muted = false;
  const mutableStdout = new Writable({
    write(chunk, encoding, callback) {
      if (!muted) {
        process.stdout.write(chunk, encoding);
      }
      callback();
    },
  });

  const rl = createInterface({
    input: process.stdin,
    output: mutableStdout,
    terminal: true,
  });

  try {
    process.stdout.write(promptText);
    muted = true;
    const answer = await rl.question('');
    muted = false;
    process.stdout.write('\n');
    return answer;
  } finally {
    rl.close();
  }
}

async function readProvisioningInput() {
  const envName = process.env.ADMIN_NAME;
  const envEmail = process.env.ADMIN_EMAIL;
  const envPassword = process.env.ADMIN_PASSWORD;

  if (envName && envEmail && envPassword) {
    return { name: envName, email: envEmail, password: envPassword };
  }

  if (!process.stdin.isTTY) {
    throw new Error(
      'Missing required provisioning inputs. Provide ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD environment variables or run in an interactive terminal.',
    );
  }

  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let name;
  let email;
  try {
    name = envName ?? (await rl.question('Admin full name: '));
    email = envEmail ?? (await rl.question('Admin email: '));
  } finally {
    rl.close();
  }

  const password =
    envPassword ?? (await promptMaskedSecret('Admin password (hidden): '));

  if (!envPassword) {
    const confirmPassword = await promptMaskedSecret(
      'Confirm password (hidden): ',
    );
    if (password !== confirmPassword) {
      throw new Error('Password confirmation does not match.');
    }
  }

  return { name, email, password };
}

async function runProvisionAdminCli(argv = []) {
  const allowAdditional = argv.includes('--allow-additional');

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

  let input;
  try {
    input = await readProvisioningInput();
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to read provisioning input';
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
    return;
  }

  const validation = provisionAdminSchema.safeParse(input);
  if (!validation.success) {
    const details = validation.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'input'}: ${issue.message}`)
      .join('\n');
    process.stderr.write(`Admin provisioning validation failed:\n${details}\n`);
    process.exitCode = 1;
    return;
  }

  const logger = createLogger(env);

  try {
    await connectDatabase(env.MONGODB_URI, logger, {
      autoIndex: env.NODE_ENV !== 'production',
      dnsServers: env.MONGODB_DNS_SERVERS,
    });

    await Admin.createIndexes();

    const emailExists = await Admin.exists({ email: validation.data.email }).exec();
    if (emailExists) {
      process.stderr.write(
        'Provisioning aborted: An Admin account with this email already exists.\n',
      );
      process.exitCode = 1;
      return;
    }

    if (!allowAdditional) {
      const existingCount = await Admin.countDocuments().exec();
      if (existingCount > 0) {
        process.stderr.write(
          'Provisioning aborted: An Admin account already exists. Pass --allow-additional to create another Admin intentionally.\n',
        );
        process.exitCode = 1;
        return;
      }
    }

    const passwordHash = await hashPassword(validation.data.password);
    const createdDoc = await Admin.create({
      name: validation.data.name,
      email: validation.data.email,
      passwordHash,
      isActive: true,
      tokenVersion: 0,
      lastLoginAt: null,
    });

    const created = toSafeAdmin(createdDoc);
    logger.info(
      { adminId: created.id, email: created.email },
      'Admin account provisioned successfully',
    );
    process.stdout.write(
      `Admin provisioned successfully.\n  ID: ${created.id}\n  Name: ${created.name}\n  Email: ${created.email}\n`,
    );
  } catch (error) {
    if (error && typeof error === 'object' && error.code === 11000) {
      process.stderr.write(
        'Provisioning aborted: An Admin account with this email already exists.\n',
      );
    } else {
      const safeMessage =
        error instanceof Error ? error.message : 'Unexpected provisioning error';
      process.stderr.write(`Provisioning failed: ${safeMessage}\n`);
    }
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
  void runProvisionAdminCli(process.argv.slice(2));
}

module.exports = { runProvisionAdminCli };
