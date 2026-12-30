const { ApiError } = require('../utils/ApiError');

function notFoundMiddleware(req, _res, next) {
  next(ApiError.notFound(`Route ${req.method} ${req.path} not found`));
}

module.exports = { notFoundMiddleware };
