const fs = require("fs");
const path = require("path");
const { DatabaseSync } = require("node:sqlite");

const config = require("../config");
const logger = require("../utils/logger");

const ROOT = path.resolve(__dirname, "../../..");

/** Absolute path to the SQLite file, resolved from the project root. */
const DB_PATH = path.isAbsolute(config.databasePath)
  ? config.databasePath
  : path.resolve(ROOT, config.databasePath);

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);

// WAL = better read concurrency; foreign keys are off by default in SQLite.
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");

// Apply the schema on load so the database is always ready to use.
db.exec(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));

/**
 * Minimal forward migration: add a column only when it is missing.
 * Fresh databases already get these from schema.sql, so this only affects
 * databases created before the column existed. Safe to run on every boot.
 */
function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some((existing) => existing.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    logger.info("Migration applied", { table, column });
  }
}

// Phase 3: extra profile fields produced by resume extraction.
ensureColumn("profiles", "location", "TEXT");
ensureColumn("profiles", "education", "TEXT NOT NULL DEFAULT '[]'");

logger.debug("Database ready", { dbPath: DB_PATH });

module.exports = { db, DB_PATH };
