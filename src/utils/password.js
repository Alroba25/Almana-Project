const { randomBytes } = require('node:crypto');
const argon2 = require('argon2');

const ARGON2_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 47_104, // 46 MiB
  timeCost: 2,
  parallelism: 1,
});

let dummyPasswordHashPromise = null;

function getDummyPasswordHash() {
  if (!dummyPasswordHashPromise) {
    dummyPasswordHashPromise = argon2.hash(
      randomBytes(32).toString('hex'),
      ARGON2_OPTIONS,
    );
  }
  return dummyPasswordHashPromise;
}

async function warmDummyPasswordHash() {
  await getDummyPasswordHash();
}

async function hashPassword(plaintext) {
  return argon2.hash(plaintext, ARGON2_OPTIONS);
}

async function verifyPassword(storedHash, plaintext) {
  try {
    return await argon2.verify(storedHash, plaintext);
  } catch {
    return false;
  }
}

async function verifyAgainstDummyHash(plaintext) {
  try {
    const dummyHash = await getDummyPasswordHash();
    await argon2.verify(dummyHash, plaintext);
  } catch {
    // Intentionally ignore dummy verification errors
  }
}

module.exports = {
  ARGON2_OPTIONS,
  warmDummyPasswordHash,
  hashPassword,
  verifyPassword,
  verifyAgainstDummyHash,
};
