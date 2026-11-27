const createApp = require("./src/app");
const config = require("./src/config");
const logger = require("./src/utils/logger");

const app = createApp();

const server = app.listen(config.port, () => {
  logger.info(`Server running on http://localhost:${config.port}`, {
    env: config.env,
  });
});

/** Friendly message if the port is already taken (e.g. a previous run). */
server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    logger.error(`Port ${config.port} is already in use. Set PORT to a free port.`);
  } else {
    logger.error(`Server error: ${error.message}`, { stack: error.stack });
  }
  process.exit(1);
});

/** Close the HTTP server cleanly on Ctrl+C / container stop signals. */
function shutdown(signal) {
  logger.info(`${signal} received, shutting down`);
  server.close(() => process.exit(0));
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// Last-resort safety nets: log and exit rather than leaving the process in an
// undefined state. Keep the process alive only for rejected promises that are
// already handled at the request level.
process.on("unhandledRejection", (reason) => {
  const message = reason instanceof Error ? reason.message : String(reason);
  logger.error("Unhandled promise rejection", {
    error: message,
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});

process.on("uncaughtException", (error) => {
  logger.error("Uncaught exception, shutting down", {
    error: error.message,
    stack: error.stack,
  });
  shutdown("uncaughtException");
});
