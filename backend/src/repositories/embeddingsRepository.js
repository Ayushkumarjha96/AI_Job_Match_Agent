const { db } = require("../db");

/** Map a raw DB row to the internal shape (vector parsed back to number[]). */
function toEmbedding(row) {
  if (!row) return null;
  return {
    id: row.id,
    ownerType: row.owner_type,
    ownerId: row.owner_id,
    model: row.model,
    dimensions: row.dimensions,
    vector: JSON.parse(row.vector),
    contentHash: row.content_hash,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Insert or replace the vector for one owner+model.
 * The UNIQUE(owner_type, owner_id, model) constraint makes this an idempotent
 * upsert, so re-indexing never creates duplicates.
 */
function upsertEmbedding({ ownerType, ownerId, model, dimensions, vector, contentHash }) {
  db.prepare(
    `INSERT INTO embeddings (owner_type, owner_id, model, dimensions, vector, content_hash)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(owner_type, owner_id, model) DO UPDATE SET
       dimensions   = excluded.dimensions,
       vector       = excluded.vector,
       content_hash = excluded.content_hash,
       updated_at   = datetime('now')`,
  ).run(ownerType, ownerId, model, dimensions, JSON.stringify(vector), contentHash);
}

function getByOwner(ownerType, ownerId, model) {
  return toEmbedding(
    db
      .prepare("SELECT * FROM embeddings WHERE owner_type = ? AND owner_id = ? AND model = ?")
      .get(ownerType, ownerId, model),
  );
}

function listByType(ownerType, model) {
  return db
    .prepare("SELECT * FROM embeddings WHERE owner_type = ? AND model = ?")
    .all(ownerType, model)
    .map(toEmbedding);
}

function deleteByOwner(ownerType, ownerId) {
  return db
    .prepare("DELETE FROM embeddings WHERE owner_type = ? AND owner_id = ?")
    .run(ownerType, ownerId).changes;
}

/** Aggregate counts, grouped by owner type + model (for the stats endpoint). */
function stats() {
  return db
    .prepare(
      `SELECT owner_type AS ownerType, model, dimensions, COUNT(*) AS count
       FROM embeddings
       GROUP BY owner_type, model, dimensions
       ORDER BY owner_type`,
    )
    .all();
}

module.exports = { upsertEmbedding, getByOwner, listByType, deleteByOwner, stats };
