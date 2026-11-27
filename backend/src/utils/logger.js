const config = require("../config");

const LEVELS = { error: 0, warn: 1, info: 2, debug: 3 };
const threshold = LEVELS[config.env === "production" ? "info" : "debug"];

function log(level, message, meta) {
  if (LEVELS[level] > threshold) return;

  const entry = {
    time: new Date().toISOString(),
    level,
    message,
  };
  if (meta) entry.meta = meta;

  const line = `${JSON.stringify(entry)}\n`;
  if (level === "error") process.stderr.write(line);
  else process.stdout.write(line);
}

module.exports = {
  error: (message, meta) => log("error", message, meta),
  warn: (message, meta) => log("warn", message, meta),
  info: (message, meta) => log("info", message, meta),
  debug: (message, meta) => log("debug", message, meta),
};
