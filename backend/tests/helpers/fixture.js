const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

/**
 * Isolated SQLite database for one test file.
 *
 * MUST be called before any module that reaches `../src/db` is required: the
 * database path is resolved from DATABASE_PATH once, at require time. Every
 * test file therefore sets up its fixture first and requires the app modules
 * inside `before()`.
 *
 * Defaults use the offline "local" embedding provider so the vector pipeline
 * runs with no API key and no network access.
 */
function createFixture({ seed = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ai-job-match-agent-"));
  const dbPath = path.join(dir, "test.sqlite");

  process.env.DATABASE_PATH = dbPath;
  process.env.EMBEDDING_PROVIDER = "local";
  process.env.EMBEDDING_AUTO_INDEX = "false"; // no background writes during tests
  process.env.LLM_PROVIDER = process.env.LLM_PROVIDER || "mock";
  process.env.LLM_MOCK_MODE = process.env.LLM_MOCK_MODE || "valid";

  const { db } = require("../../src/db");

  let seeded = null;
  if (seed) {
    const seedJobs = require("../../src/db/seed");
    seeded = seedJobs({ reset: true });
  }

  return {
    db,
    dbPath,
    dir,
    seeded,
    cleanup() {
      try {
        db.close();
      } catch {
        /* already closed */
      }
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        /* best effort on Windows file locks */
      }
    },
  };
}

module.exports = { createFixture };
