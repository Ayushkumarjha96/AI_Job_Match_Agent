const embeddingsRepository = require("../repositories/embeddingsRepository");
const { cosineSimilarity } = require("./cosine");

/**
 * Local-first vector store: vectors live in the SQLite `embeddings` table and
 * similarity is computed in-process with cosine distance. Fine for tens of
 * thousands of vectors; a pgvector/Pinecone store implementing the same
 * contract can replace it for scale.
 *
 * Contract: { upsert, getByOwner, deleteByOwner, search, stats }
 */
function upsert({ ownerType, ownerId, model, vector, contentHash }) {
  embeddingsRepository.upsertEmbedding({
    ownerType,
    ownerId,
    model,
    dimensions: vector.length,
    vector,
    contentHash,
  });
}

function getByOwner(ownerType, ownerId, model) {
  return embeddingsRepository.getByOwner(ownerType, ownerId, model);
}

function deleteByOwner(ownerType, ownerId) {
  return embeddingsRepository.deleteByOwner(ownerType, ownerId);
}

function stats() {
  return embeddingsRepository.stats();
}

/**
 * Rank stored vectors of one owner type against a query vector.
 * `candidateIds`, when given, restricts scoring to those owners (useful to
 * pre-filter by structured criteria before the similarity pass).
 */
function search({ vector, model, ownerType, limit = 10, candidateIds }) {
  const rows = embeddingsRepository.listByType(ownerType, model);
  const allowed = candidateIds ? new Set(candidateIds) : null;

  const scored = [];
  for (const row of rows) {
    if (allowed && !allowed.has(row.ownerId)) continue;
    if (row.vector.length !== vector.length) continue; // never mix embedding spaces
    scored.push({ ownerId: row.ownerId, score: cosineSimilarity(vector, row.vector) });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

module.exports = { upsert, getByOwner, deleteByOwner, search, stats };
