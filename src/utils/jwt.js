const { randomUUID } = require('node:crypto');
const jwt = require('jsonwebtoken');
const { ApiError } = require('./ApiError');

const JWT_ISSUER = 'smartmed-qr-api';
const JWT_AUDIENCE = 'smartmed-qr-admin';
const JWT_ALGORITHM = 'HS256';

const DURATION_MULTIPLIERS_MS = {
  s: 1_000,
  m: 60_000,
  h: 3_600_000,
  d: 86_400_000,
};

function parseDurationToMs(duration) {
  const match = /^(\d+)([smhd])$/.exec(String(duration).trim());
  if (!match) {
    throw new Error(`Invalid duration format: "${duration}"`);
  }

  const amount = Number.parseInt(match[1], 10);
  const multiplier = DURATION_MULTIPLIERS_MS[match[2]];
  if (!Number.isFinite(amount) || amount <= 0 || multiplier === undefined) {
    throw new Error(`Invalid duration value: "${duration}"`);
  }

  return amount * multiplier;
}

function signAdminToken({ adminId, tokenVersion }, config) {
  const maxAgeMs = parseDurationToMs(config.JWT_ACCESS_EXPIRES_IN);
  const expiresInSeconds = Math.max(1, Math.floor(maxAgeMs / 1000));

  const token = jwt.sign(
    {
      type: 'access',
      ver: tokenVersion,
    },
    config.JWT_ACCESS_SECRET,
    {
      algorithm: JWT_ALGORITHM,
      subject: adminId,
      jwtid: randomUUID(),
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: expiresInSeconds,
    },
  );

  return { token, maxAgeMs };
}

function verifyAdminToken(token, config) {
  let decoded;
  try {
    decoded = jwt.verify(token, config.JWT_ACCESS_SECRET, {
      algorithms: [JWT_ALGORITHM],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  } catch {
    throw ApiError.unauthorized('Invalid or expired authentication token');
  }

  if (
    !decoded ||
    typeof decoded !== 'object' ||
    decoded.type !== 'access' ||
    typeof decoded.sub !== 'string' ||
    decoded.sub.trim().length === 0 ||
    typeof decoded.ver !== 'number' ||
    !Number.isInteger(decoded.ver) ||
    decoded.ver < 0
  ) {
    throw ApiError.unauthorized('Invalid or expired authentication token');
  }

  return {
    sub: decoded.sub,
    ver: decoded.ver,
    jti: decoded.jti,
    iat: decoded.iat,
    exp: decoded.exp,
  };
}

module.exports = {
  parseDurationToMs,
  signAdminToken,
  verifyAdminToken,
};
