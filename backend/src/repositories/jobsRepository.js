const { db } = require("../db");

/** Serialize a JS array for storage in a TEXT column. */
function toJsonArray(value) {
  return JSON.stringify(Array.isArray(value) ? value : []);
}

/** Safely parse a JSON-encoded array column back into a JS array. */
function parseJsonArray(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** Map a raw DB row to the API shape (camelCase + correct types). */
function toJob(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    company: row.company,
    description: row.description,
    location: row.location,
    remote: Boolean(row.remote),
    employmentType: row.employment_type,
    seniority: row.seniority,
    salaryMin: row.salary_min,
    salaryMax: row.salary_max,
    salaryCurrency: row.salary_currency,
    skills: parseJsonArray(row.skills),
    postedAt: row.posted_at,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// API field name -> DB column name.
const FIELD_MAP = {
  title: "title",
  company: "company",
  description: "description",
  location: "location",
  remote: "remote",
  employmentType: "employment_type",
  seniority: "seniority",
  salaryMin: "salary_min",
  salaryMax: "salary_max",
  salaryCurrency: "salary_currency",
  skills: "skills",
  postedAt: "posted_at",
  source: "source",
};

/** Convert one API field value into the value SQLite should store. */
function toColumnValue(key, value) {
  if (key === "remote") return value ? 1 : 0;
  if (key === "skills") return toJsonArray(value);
  return value ?? null;
}

function getJobById(id) {
  return toJob(db.prepare("SELECT * FROM jobs WHERE id = ?").get(id));
}

/**
 * Build the shared WHERE clause for job filters. Kept in one place so listJobs,
 * listJobIds (semantic pre-filtering) and any future caller agree.
 */
function buildJobWhere(filters = {}) {
  const { search, location, remote, seniority, employmentType, minSalary } = filters;
  const where = [];
  const params = [];

  if (search) {
    where.push("(title LIKE ? OR company LIKE ? OR description LIKE ? OR skills LIKE ?)");
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }
  if (location) {
    where.push("location LIKE ?");
    params.push(`%${location}%`);
  }
  if (remote !== undefined) {
    where.push("remote = ?");
    params.push(remote ? 1 : 0);
  }
  if (seniority) {
    where.push("seniority = ?");
    params.push(seniority);
  }
  if (employmentType) {
    where.push("employment_type = ?");
    params.push(employmentType);
  }
  if (minSalary !== undefined) {
    where.push("(salary_max IS NULL OR salary_max >= ?)");
    params.push(minSalary);
  }

  return { whereSql: where.length ? `WHERE ${where.join(" AND ")}` : "", params };
}

/** Ids of jobs matching the structured filters (used to pre-filter vectors). */
function listJobIds(filters = {}) {
  const { whereSql, params } = buildJobWhere(filters);
  return db
    .prepare(`SELECT id FROM jobs ${whereSql}`)
    .all(...params)
    .map((row) => row.id);
}

/** Every job, used by the embedding backfill (no pagination). */
function listAllJobs() {
  return db.prepare("SELECT * FROM jobs ORDER BY id").all().map(toJob);
}

function listJobs(filters = {}) {
  const { limit = 20, offset = 0 } = filters;
  const { whereSql, params } = buildJobWhere(filters);

  const { total } = db
    .prepare(`SELECT COUNT(*) AS total FROM jobs ${whereSql}`)
    .get(...params);

  const rows = db
    .prepare(
      `SELECT * FROM jobs ${whereSql}
       ORDER BY datetime(posted_at) DESC, id DESC
       LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset);

  return { total, items: rows.map(toJob) };
}

function createJob(input) {
  // Only insert columns that were actually provided so DB defaults apply
  // (remote=0, salary_currency='USD', skills='[]', ...).
  const data = {
    ...input,
    source: input.source ?? "api",
    postedAt: input.postedAt ?? new Date().toISOString().slice(0, 10),
  };

  const keys = Object.keys(FIELD_MAP).filter((key) => data[key] !== undefined);
  const columns = keys.map((key) => FIELD_MAP[key]);
  const values = keys.map((key) => toColumnValue(key, data[key]));
  const placeholders = columns.map(() => "?").join(", ");

  const result = db
    .prepare(`INSERT INTO jobs (${columns.join(", ")}) VALUES (${placeholders})`)
    .run(...values);

  return getJobById(Number(result.lastInsertRowid));
}

function updateJob(id, patch) {
  if (!getJobById(id)) return null;

  const sets = [];
  const params = [];
  for (const [key, column] of Object.entries(FIELD_MAP)) {
    if (patch[key] !== undefined) {
      sets.push(`${column} = ?`);
      params.push(toColumnValue(key, patch[key]));
    }
  }

  if (sets.length) {
    sets.push("updated_at = datetime('now')");
    db.prepare(`UPDATE jobs SET ${sets.join(", ")} WHERE id = ?`).run(...params, id);
  }

  return getJobById(id);
}

function deleteJob(id) {
  return db.prepare("DELETE FROM jobs WHERE id = ?").run(id).changes > 0;
}

module.exports = {
  listJobs,
  listJobIds,
  listAllJobs,
  getJobById,
  createJob,
  updateJob,
  deleteJob,
};
