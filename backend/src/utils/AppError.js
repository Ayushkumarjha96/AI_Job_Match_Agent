/**
 * Error type for expected/operational failures (bad input, not found, etc.).
 * The error handler maps `statusCode` to the HTTP response and only hides
 * the message for unexpected 5xx errors in production.
 */
class AppError extends Error {
  constructor(message, statusCode = 500, details) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
