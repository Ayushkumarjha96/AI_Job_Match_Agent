const fs = require("fs");
const path = require("path");

const { db } = require("./index");

const SEED_FILE = path.resolve(__dirname, "../../../data/seed/jobs.json");

const INSERT_SQL = `
  INSERT INTO jobs
    (title, company, description, location, remote, employment_type, seniority,
     salary_min, salary_max, salary_currency, skills, posted_at, source)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

/**
 * Load seed jobs into the database.
 * Skips silently when jobs already exist unless `reset` is true.
 */
function seedJobs({ reset = false } = {}) {
  if (reset) {
    db.exec("DELETE FROM jobs;");
    db.exec("DELETE FROM sqlite_sequence WHERE name = 'jobs';");
  }

  const { count } = db.prepare("SELECT COUNT(*) AS count FROM jobs").get();
  if (count > 0) {
    return { inserted: 0, skipped: true, existing: count };
  }

  const jobs = JSON.parse(fs.readFileSync(SEED_FILE, "utf8"));
  const insert = db.prepare(INSERT_SQL);

  db.exec("BEGIN");
  try {
    for (const job of jobs) {
      insert.run(
        job.title,
        job.company,
        job.description,
        job.location ?? null,
        job.remote ? 1 : 0,
        job.employment_type ?? null,
        job.seniority ?? null,
        job.salary_min ?? null,
        job.salary_max ?? null,
        job.salary_currency ?? "USD",
        JSON.stringify(job.skills ?? []),
        job.posted_at ?? null,
        job.source ?? "seed",
      );
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }

  return { inserted: jobs.length, skipped: false, existing: 0 };
}

if (require.main === module) {
  const reset = process.argv.includes("--reset");
  const result = seedJobs({ reset });

  if (result.skipped) {
    console.log(`Jobs already present (${result.existing}). Use "npm run db:reset" to reseed.`);
  } else {
    console.log(`Seeded ${result.inserted} jobs.`);
  }
}

module.exports = seedJobs;
