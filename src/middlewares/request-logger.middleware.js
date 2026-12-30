const { randomUUID } = require('node:crypto');
const pinoHttp = require('pino-http');

const SAFE_REQUEST_ID_PATTERN = /^[a-zA-Z0-9._-]{1,64}$/;

function resolveRequestId(req, res) {
  const headerValue = req.headers['x-request-id'];
  const candidate = Array.isArray(headerValue) ? headerValue[0] : headerValue;

  const requestId =
    typeof candidate === 'string' && SAFE_REQUEST_ID_PATTERN.test(candidate)
      ? candidate
      : randomUUID();

  res.setHeader('X-Request-Id', requestId);
  return requestId;
}

function createRequestLoggerMiddleware(logger) {
  const middleware = pinoHttp({
    logger,
    genReqId: resolveRequestId,
    customLogLevel(_req, res, error) {
      if (error || res.statusCode >= 500) return 'error';
      if (res.statusCode >= 400) return 'warn';
      return 'info';
    },
    serializers: {
      req(req) {
        const socketAddress = req.socket?.remoteAddress;
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split('?')[0],
          clientIp: req.ip ?? socketAddress,
          remoteAddress: socketAddress,
        };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  });

  return (req, res, next) => {
    middleware(req, res, next);
  };
}

module.exports = { createRequestLoggerMiddleware };
