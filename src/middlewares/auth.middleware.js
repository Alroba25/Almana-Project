const mongoose = require('mongoose');
const { getAdminCookieName } = require('../config/cookies');
const { Admin, toSafeAdmin } = require('../models/Admin');
const { ApiError } = require('../utils/ApiError');
const { asyncHandler } = require('../utils/asyncHandler');
const { verifyAdminToken } = require('../utils/jwt');

/**
 * Protects Admin routes using the HTTP-only JWT cookie.
 * Verifies signature, expiry, active Admin status, and `tokenVersion`
 * so logout immediately invalidates old tokens.
 */
function createRequireAdminAuth(config, deps = {}) {
  const AdminModel = deps.AdminModel || Admin;
  const cookieName = getAdminCookieName(config);

  return asyncHandler(async (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');

    const rawToken = req.cookies?.[cookieName];
    if (typeof rawToken !== 'string' || rawToken.trim().length === 0) {
      throw ApiError.unauthorized('Authentication required');
    }

    const payload = verifyAdminToken(rawToken, config);

    if (!mongoose.isValidObjectId(payload.sub)) {
      throw ApiError.unauthorized('Invalid or expired authentication token');
    }

    const admin = await AdminModel.findById(payload.sub)
      .select('+tokenVersion')
      .exec();

    if (!admin || !admin.isActive || admin.tokenVersion !== payload.ver) {
      throw ApiError.unauthorized('Invalid or expired authentication token');
    }

    req.admin = toSafeAdmin(admin);
    next();
  });
}

module.exports = { createRequireAdminAuth };
