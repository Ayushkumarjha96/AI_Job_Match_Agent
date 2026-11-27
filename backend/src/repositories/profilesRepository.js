const { db } = require("../db");

function toJsonArray(value) {
  return JSON.stringify(Array.isArray(value) ? value : []);
}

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
function toProfile(row) {
  if (!row) return null;
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    headline: row.headline,
    summary: row.summary,
    resumeText: row.resume_text,
    location: row.location,
    skills: parseJsonArray(row.skills),
    education: parseJsonArray(row.education),
    yearsExperience: row.years_experience,
    seniority: row.seniority,
    preferredLocations: parseJsonArray(row.preferred_locations),
    remoteOk: Boolean(row.remote_ok),
    desiredSalaryMin: row.desired_salary_min,
    desiredSalaryMax: row.desired_salary_max,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const FIELD_MAP = {
  fullName: "full_name",
  email: "email",
  headline: "headline",
  summary: "summary",
  resumeText: "resume_text",
  location: "location",
  skills: "skills",
  education: "education",
  yearsExperience: "years_experience",
  seniority: "seniority",
  preferredLocations: "preferred_locations",
  remoteOk: "remote_ok",
  desiredSalaryMin: "desired_salary_min",
  desiredSalaryMax: "desired_salary_max",
};

function toColumnValue(key, value) {
  if (key === "remoteOk") return value ? 1 : 0;
  if (key === "skills" || key === "education" || key === "preferredLocations") {
    return toJsonArray(value);
  }
  return value ?? null;
}

function getProfileById(id) {
  return toProfile(db.prepare("SELECT * FROM profiles WHERE id = ?").get(id));
}

function listProfiles({ limit = 20, offset = 0 } = {}) {
  const { total } = db.prepare("SELECT COUNT(*) AS total FROM profiles").get();
  const rows = db
    .prepare("SELECT * FROM profiles ORDER BY id DESC LIMIT ? OFFSET ?")
    .all(limit, offset);
  return { total, items: rows.map(toProfile) };
}

/** Every profile, used by the embedding backfill (no pagination). */
function listAllProfiles() {
  return db.prepare("SELECT * FROM profiles ORDER BY id").all().map(toProfile);
}

function createProfile(input) {
  // Only insert provided columns so DB defaults apply (remote_ok=1, skills='[]', ...).
  const keys = Object.keys(FIELD_MAP).filter((key) => input[key] !== undefined);
  const columns = keys.map((key) => FIELD_MAP[key]);
  const values = keys.map((key) => toColumnValue(key, input[key]));
  const placeholders = columns.map(() => "?").join(", ");

  const result = db
    .prepare(`INSERT INTO profiles (${columns.join(", ")}) VALUES (${placeholders})`)
    .run(...values);

  return getProfileById(Number(result.lastInsertRowid));
}

function updateProfile(id, patch) {
  if (!getProfileById(id)) return null;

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
    db.prepare(`UPDATE profiles SET ${sets.join(", ")} WHERE id = ?`).run(...params, id);
  }

  return getProfileById(id);
}

function deleteProfile(id) {
  return db.prepare("DELETE FROM profiles WHERE id = ?").run(id).changes > 0;
}

module.exports = {
  listProfiles,
  listAllProfiles,
  getProfileById,
  createProfile,
  updateProfile,
  deleteProfile,
};
