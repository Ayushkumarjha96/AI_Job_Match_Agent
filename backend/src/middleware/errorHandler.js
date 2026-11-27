const config = require("../config");
const logger = require("../utils/logger");

/** Catch-all for unmatched routes -> standardized 404 payload. */
function notFound(req, res) {
  res.status(404).json({
    error: {
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
}

/**
 * Centralized error handler. Must keep the 4-argument signature for Express
 * to treat it as an error handler.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // `statusCode` is our convention; `status` covers http-errors style errors
  // (e.g. body-parser's malformed-JSON error, which is a 400).
  const statusCode = err.statusCode || err.status || 500;

  if (statusCode >= 500) {
    logger.error(err.message, { stack: err.stack, path: req.originalUrl });
  } else {
    logger.warn(err.message, { path: req.originalUrl });
  }

  const hideMessage = statusCode >= 500 && config.env === "production";
  const body = {
    error: {
      message: hideMessage ? "Internal server error" : err.message,
    },
  };
  if (err.details) body.error.details = err.details;

  res.status(statusCode).json(body);
}

module.exports = { notFound, errorHandler };
