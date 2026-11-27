const logger = require("../utils/logger");

/**
 * Logs one line per completed request with method, path, status and duration.
 * Kept dependency-free on purpose; can be swapped for pino/morgan later.
 */
function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    logger.info(`${req.method} ${req.originalUrl} ${res.statusCode}`, {
      durationMs: Math.round(durationMs),
    });
  });

  next();
}

module.exports = requestLogger;
