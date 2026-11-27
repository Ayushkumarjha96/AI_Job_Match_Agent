const express = require("express");
const cors = require("cors");

const config = require("./config");
const apiRouter = require("./routes");
const requestLogger = require("./middleware/requestLogger");
const { notFound, errorHandler } = require("./middleware/errorHandler");

/**
 * Builds the Express app. Kept separate from the server bootstrap so it can be
 * imported directly by tests (supertest) without opening a port.
 */
function createApp() {
  const app = express();

  // Restrict origins in production via CORS_ORIGIN; permissive by default.
  app.use(cors(config.corsOrigin ? { origin: config.corsOrigin } : undefined));
  app.use(express.json({ limit: "1mb" }));
  app.use(requestLogger);

  app.get("/", (req, res) => {
    res.json({ message: "AI Job Match Agent API is running 🚀" });
  });

  app.use("/api/v1", apiRouter);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
