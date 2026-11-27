const AppError = require("../utils/AppError");

const jobsRepository = require("../repositories/jobsRepository");
const profilesRepository = require("../repositories/profilesRepository");

const { getEmbeddingProvider, buildProfileText } = require("../embeddings");
const { getVectorStore } = require("../vector");

/**
 * Semantic job search.
 *
 * Either pass a free-text `query` or a `profileId` (the profile's text is
 * embedded with the same model, so "find jobs like this resume" works).
 * Optional structured `filters` are applied first to narrow the candidate set
 * (a lightweight hybrid search), then cosine similarity ranks the rest.
 */
async function semanticSearchJobs({ query, profileId, limit = 10, minScore, filters = {} }) {
  const provider = getEmbeddingProvider();
  const store = getVectorStore();

  let queryText = query;
  let mode = "query";

  if (profileId !== undefined) {
    const profile = profilesRepository.getProfileById(profileId);
    if (!profile) throw new AppError("Profile not found", 404);
    queryText = buildProfileText(profile);
    mode = "profile";
  }

  const queryVector = await provider.embedOne(queryText);

  const hasFilters = Object.values(filters).some((value) => value !== undefined);
  const candidateIds = hasFilters ? jobsRepository.listJobIds(filters) : undefined;

  // Over-fetch a little so that dropping un-hydratable/low-score rows still
  // leaves enough results, then trim to `limit` after filtering.
  const ranked = store.search({
    vector: queryVector,
    model: provider.name,
    ownerType: "job",
    limit: Math.max(limit * 4, limit),
    candidateIds,
  });

  const items = [];
  for (const { ownerId, score } of ranked) {
    if (minScore !== undefined && score < minScore) continue;
    const job = jobsRepository.getJobById(ownerId);
    if (!job) continue;
    items.push({ ...job, score: Number(score.toFixed(4)) });
    if (items.length >= limit) break;
  }

  return { items, model: provider.name, mode, filtered: hasFilters };
}

module.exports = { semanticSearchJobs };
