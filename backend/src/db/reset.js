const fs = require("fs");
const path = require("path");

const config = require("../config");

// Resolve the same path the DB module uses, without opening the connection.
const ROOT = path.resolve(__dirname, "../../..");
const DB_PATH = path.isAbsolute(config.databasePath)
  ? config.databasePath
  : path.resolve(ROOT, config.databasePath);

// Remove the database and its WAL sidecar files before recreating the schema.
for (const suffix of ["", "-wal", "-shm"]) {
  const file = `${DB_PATH}${suffix}`;
  if (fs.existsSync(file)) fs.rmSync(file);
}

// Requiring after deletion forces a fresh connection + schema.
require("./index");
const seedJobs = require("./seed");

const result = seedJobs();
console.log(`Reset complete. Seeded ${result.inserted} jobs at ${DB_PATH}`);
