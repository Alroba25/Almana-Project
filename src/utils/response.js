function sendSuccess(res, { statusCode = 200, message, data = {} }) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

function sendError(res, { statusCode, message, errors = [], stack }) {
  const payload = {
    success: false,
    message,
    errors,
  };

  if (stack) {
    payload.stack = stack;
  }

  return res.status(statusCode).json(payload);
}

module.exports = {
  sendSuccess,
  sendError,
};
