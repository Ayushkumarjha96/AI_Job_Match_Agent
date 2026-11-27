-- AI Job Match Agent — schema (Phase 1)
-- Applied on every boot via CREATE TABLE IF NOT EXISTS (idempotent).

CREATE TABLE IF NOT EXISTS jobs (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  title           TEXT    NOT NULL,
  company         TEXT    NOT NULL,
  description     TEXT    NOT NULL,
  location        TEXT,
  remote          INTEGER NOT NULL DEFAULT 0,          -- 0/1 boolean
  employment_type TEXT,                                -- full-time | part-time | contract | internship
  seniority       TEXT,                                -- intern | junior | mid | senior | lead
  salary_min      INTEGER,
  salary_max      INTEGER,
  salary_currency TEXT    NOT NULL DEFAULT 'USD',
  skills          TEXT    NOT NULL DEFAULT '[]',       -- JSON-encoded string[]
  posted_at       TEXT,                                -- ISO date string
  source          TEXT    NOT NULL DEFAULT 'seed',
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_jobs_location   ON jobs(location);
CREATE INDEX IF NOT EXISTS idx_jobs_seniority  ON jobs(seniority);
CREATE INDEX IF NOT EXISTS idx_jobs_company    ON jobs(company);

CREATE TABLE IF NOT EXISTS profiles (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name           TEXT    NOT NULL,
  email               TEXT    UNIQUE,
  headline            TEXT,
  summary             TEXT,
  resume_text         TEXT,                            -- raw resume text (parsed in Phase 3)
  location            TEXT,                            -- current location (Phase 3)
  skills              TEXT    NOT NULL DEFAULT '[]',   -- JSON-encoded string[]
  education           TEXT    NOT NULL DEFAULT '[]',   -- JSON-encoded string[] (Phase 3)
  years_experience    INTEGER,
  seniority           TEXT,
  preferred_locations TEXT    NOT NULL DEFAULT '[]',   -- JSON-encoded string[]
  remote_ok           INTEGER NOT NULL DEFAULT 1,      -- 0/1 boolean
  desired_salary_min  INTEGER,
  desired_salary_max  INTEGER,
  created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_profiles_seniority ON profiles(seniority);
CREATE INDEX IF NOT EXISTS idx_profiles_email     ON profiles(email);

-- Phase 2: embeddings.
-- Polymorphic owner (jobs/profiles) so no FK; the (owner_type, owner_id) pair
-- is resolved and validated in the service layer. `model` is part of the key so
-- two providers/models can coexist, and switching models never mixes spaces.
CREATE TABLE IF NOT EXISTS embeddings (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_type   TEXT    NOT NULL,               -- 'job' | 'profile'
  owner_id     INTEGER NOT NULL,
  model        TEXT    NOT NULL,               -- e.g. 'openai:text-embedding-3-small'
  dimensions   INTEGER NOT NULL,               -- vector length (for sanity checks)
  vector       TEXT    NOT NULL,               -- JSON-encoded number[]
  content_hash TEXT    NOT NULL,               -- sha256 of the source text + model
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (owner_type, owner_id, model)
);

CREATE INDEX IF NOT EXISTS idx_embeddings_owner ON embeddings(owner_type, owner_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_model ON embeddings(model);
