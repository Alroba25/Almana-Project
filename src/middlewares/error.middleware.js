const mongoose = require('mongoose');
const { ZodError } = require('zod');
const { ApiError } = require('../utils/ApiError');
const { sendError } = require('../utils/response');

function isObjectRecord(value) {
  return typeof value === 'object' && value !== null;
}

function isMalformedJsonError(error) {
  return (
    error instanceof SyntaxError &&
    isObjectRecord(error) &&
    error.status === 400 &&
    'body' in error
  );
}

function isPayloadTooLargeError(error) {
  return (
    isObjectRecord(error) &&
    (error.type === 'entity.too.large' || error.status === 413)
  );
}

function isMongoDuplicateKeyError(error) {
  return isObjectRecord(error) && error.code === 11000;
}

function isDatabaseConnectivityError(error) {
  if (!(error instanceof Error)) return false;
  return (
    error.name === 'MongoNetworkError' ||
    error.name === 'MongoServerSelectionError' ||
    error.name === 'MongooseServerSelectionError' ||
    error.name === 'MongoTimeoutError'
  );
}

function normalizeError(error) {
  if (error instanceof ApiError) {
    return {
      statusCode: error.statusCode,
      message: error.message,
      errors: error.errors,
      isOperational: error.isOperational,
    };
  }

  if (error instanceof ZodError) {
    const errors = error.issues.map((issue) => {
      const detail = { message: issue.message, code: issue.code };
      if (issue.path.length > 0) {
        detail.field = issue.path.map((segment) => String(segment)).join('.');
      }
      return detail;
    });
    return {
      statusCode: 400,
      message: 'Validation failed',
      errors,
      isOperational: true,
    };
  }

  if (isMalformedJsonError(error)) {
    return {
      statusCode: 400,
      message: 'Malformed JSON request body',
      errors: [
        { code: 'INVALID_JSON', message: 'Request body must be valid JSON' },
      ],
      isOperational: true,
    };
  }

  if (isPayloadTooLargeError(error)) {
    return {
      statusCode: 413,
      message: 'Request payload too large',
      errors: [
        {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request body exceeds the maximum allowed size',
        },
      ],
      isOperational: true,
    };
  }

  if (error instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(error.errors).map((entry) => ({
      field: entry.path,
      message: entry.message,
      code: 'DB_VALIDATION_ERROR',
    }));
    return {
      statusCode: 400,
      message: 'Database validation failed',
      errors,
      isOperational: true,
    };
  }

  if (error instanceof mongoose.Error.CastError) {
    return {
      statusCode: 400,
      message: 'Invalid identifier or parameter format',
      errors: [
        {
          field: error.path,
          message: `Invalid value for ${error.path}`,
          code: 'INVALID_FORMAT',
        },
      ],
      isOperational: true,
    };
  }

  if (isMongoDuplicateKeyError(error)) {
    const fields = error.keyPattern ? Object.keys(error.keyPattern) : [];
    const errors =
      fields.length > 0
        ? fields.map((field) => ({
            field,
            message: `${field} already exists`,
            code: 'DUPLICATE_KEY',
          }))
        : [
            {
              code: 'DUPLICATE_KEY',
              message: 'A record with the same unique value already exists',
            },
          ];
    return {
      statusCode: 409,
      message: 'Resource already exists',
      errors,
      isOperational: true,
    };
  }

  if (isDatabaseConnectivityError(error)) {
    return {
      statusCode: 503,
      message: 'Database service is temporarily unavailable',
      errors: [],
      isOperational: false,
    };
  }

  return {
    statusCode: 500,
    message: 'Internal server error',
    errors: [],
    isOperational: false,
  };
}

function createErrorMiddleware({ nodeEnv, logger }) {
  const isProduction = nodeEnv === 'production';

  return (error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const normalized = normalizeError(error);

    if (normalized.statusCode >= 500 || !normalized.isOperational) {
      logger.error(
        {
          err: error instanceof Error ? error : undefined,
          statusCode: normalized.statusCode,
          method: req.method,
          path: req.path,
        },
        'Server error while handling request',
      );
    } else {
      logger.warn(
        {
          statusCode: normalized.statusCode,
          method: req.method,
          path: req.path,
          message: normalized.message,
        },
        'Client error while handling request',
      );
    }

    const shouldMaskInternals =
      isProduction && (!normalized.isOperational || normalized.statusCode >= 500);

    const safeMessage = shouldMaskInternals
      ? normalized.statusCode === 503
        ? 'Service temporarily unavailable'
        : 'Internal server error'
      : normalized.message;

    const safeErrors = shouldMaskInternals ? [] : normalized.errors;
    const stack =
      nodeEnv === 'development' && error instanceof Error
        ? error.stack
        : undefined;

    sendError(res, {
      statusCode: normalized.statusCode,
      message: safeMessage,
      errors: safeErrors,
      stack,
    });
  };
}

module.exports = { createErrorMiddleware };
