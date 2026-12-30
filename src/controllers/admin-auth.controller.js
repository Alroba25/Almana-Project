const {
  createAdminCookieOptions,
  createClearAdminCookieOptions,
  getAdminCookieName,
} = require('../config/cookies');
const { Admin, toSafeAdmin } = require('../models/Admin');
const { ApiError } = require('../utils/ApiError');
const { asyncHandler } = require('../utils/asyncHandler');
const { signAdminToken, verifyAdminToken } = require('../utils/jwt');
const {
  verifyAgainstDummyHash,
  verifyPassword,
} = require('../utils/password');
const { sendSuccess } = require('../utils/response');

const INVALID_CREDENTIALS_MESSAGE = 'Invalid email or password';

function createAdminAuthController(config, logger, deps = {}) {
  const AdminModel = deps.AdminModel || Admin;
  const cookieName = getAdminCookieName(config);

  return {
    login: asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');

      const { email, password } = req.validated?.body ?? req.body;
      const normalizedEmail = email.trim().toLowerCase();

      const admin = await AdminModel.findOne({ email: normalizedEmail })
        .select('+passwordHash +tokenVersion')
        .exec();

      if (!admin || !admin.isActive) {
        await verifyAgainstDummyHash(password);
        logger?.warn({ event: 'admin.login.failed' }, 'Admin login failed');
        throw ApiError.unauthorized(INVALID_CREDENTIALS_MESSAGE);
      }

      const validPassword = await verifyPassword(admin.passwordHash, password);
      if (!validPassword) {
        logger?.warn(
          { event: 'admin.login.failed', adminId: admin._id.toString() },
          'Admin login failed',
        );
        throw ApiError.unauthorized(INVALID_CREDENTIALS_MESSAGE);
      }

      const tokenVersion = admin.tokenVersion ?? 0;
      const updatedAdmin = await AdminModel.findOneAndUpdate(
        { _id: admin._id, isActive: true, tokenVersion },
        { $set: { lastLoginAt: new Date() } },
        { new: true },
      ).exec();

      if (!updatedAdmin) {
        throw ApiError.unauthorized(INVALID_CREDENTIALS_MESSAGE);
      }

      const { token, maxAgeMs } = signAdminToken(
        { adminId: updatedAdmin._id.toString(), tokenVersion },
        config,
      );

      res.cookie(cookieName, token, createAdminCookieOptions(config, maxAgeMs));

      logger?.info(
        { event: 'admin.login.success', adminId: updatedAdmin._id.toString() },
        'Admin login succeeded',
      );

      sendSuccess(res, {
        message: 'Login successful',
        data: { admin: toSafeAdmin(updatedAdmin) },
      });
    }),

    logout: asyncHandler(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Pragma', 'no-cache');

      const rawToken = req.cookies?.[cookieName];
      if (typeof rawToken === 'string' && rawToken.trim().length > 0) {
        try {
          const payload = verifyAdminToken(rawToken, config);
          await AdminModel.updateOne(
            { _id: payload.sub, tokenVersion: payload.ver },
            { $inc: { tokenVersion: 1 } },
          ).exec();
          logger?.info(
            { event: 'admin.logout', adminId: payload.sub },
            'Admin logged out',
          );
        } catch {
          // Ignore invalid/expired token during logout; still clear the cookie.
        }
      }

      res.clearCookie(cookieName, createClearAdminCookieOptions(config));

      sendSuccess(res, {
        message: 'Logout successful',
        data: {},
      });
    }),

    me: asyncHandler(async (req, res) => {
      if (!req.admin) {
        throw ApiError.unauthorized('Authentication required');
      }

      sendSuccess(res, {
        message: 'Admin profile retrieved successfully',
        data: { admin: req.admin },
      });
    }),
  };
}

module.exports = { createAdminAuthController };
