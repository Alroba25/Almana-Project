const ADMIN_AUTH_COOKIE_NAME = 'smartmed_admin_token';
const SECURE_COOKIE_PREFIX = '__Secure-';

function getAdminCookieName(config) {
  return config.COOKIE_SECURE
    ? `${SECURE_COOKIE_PREFIX}${ADMIN_AUTH_COOKIE_NAME}`
    : ADMIN_AUTH_COOKIE_NAME;
}

function getAdminCookiePath(config) {
  return `${config.API_PREFIX}/admin`;
}

function createAdminCookieOptions(config, maxAgeMs) {
  const options = {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: config.COOKIE_SAME_SITE,
    path: getAdminCookiePath(config),
  };

  if (maxAgeMs !== undefined) {
    options.maxAge = maxAgeMs;
  }

  return options;
}

function createClearAdminCookieOptions(config) {
  return createAdminCookieOptions(config);
}

module.exports = {
  ADMIN_AUTH_COOKIE_NAME,
  getAdminCookieName,
  getAdminCookiePath,
  createAdminCookieOptions,
  createClearAdminCookieOptions,
};
