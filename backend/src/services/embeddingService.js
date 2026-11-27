const config = require("../config");
const logger = require("../utils/logger");

const jobsRepository = require("../repositories/jobsRepository");
const profilesRepository = require("../repositories/profilesRepository");

const { getEmbeddingProvider, buildJobText, buildProfileText, hashContent } = require("../embeddings");
const { getVectorStore } = require("../vector");

const OWNER_TYPE = { job: "job", profile: "profile" };

/**
 * Embed a batch of owners and (re)store their vectors, skipping owners whose
 * content hash is unchanged. Shared by the job and profile indexers.
 */
async function indexOwners(ownerType, items, buildText, { force = false } = {}) {
  const provider = getEmbeddingProvider(); // throws 503 if provider unconfigured
  const store = getVectorStore();
  const model = provider.name;

  const pending = [];
  for (const item of items) {
    const text = buildText(item);
    const contentHash = hashContent(text, model);

    if (!force) {
      const existing = store.getByOwner(ownerType, item.id, model);
      if (existing && existing.contentHash === contentHash) continue; // vector is still valid
    }
    pending.push({ id: item.id, text, contentHash });
  }

  if (pending.length) {
    const vectors = await provider.embed(pending.map((item) => item.text));
    pending.forEach((item, i) => {
      store.upsert({
        ownerType,
        ownerId: item.id,
        model,
        vector: vectors[i],
        contentHash: item.contentHash,
      });
    });
  }

  return {
    ownerType,
    model,
    total: items.length,
    embedded: pending.length,
    skipped: items.length - pending.length,
  };
}

/** Embed a single job (by full job object). */
function indexJob(job, options) {
  return indexOwners(OWNER_TYPE.job, [job], buildJobText, options);
}

/** Embed a single profile (by full profile object). */
function indexProfile(profile, options) {
  return indexOwners(OWNER_TYPE.profile, [profile], buildProfileText, options);
}

/** Backfill: embed every job in the database. */
function indexAllJobs(options) {
  return indexOwners(OWNER_TYPE.job, jobsRepository.listAllJobs(), buildJobText, options);
}

/** Backfill: embed every profile in the database. */
function indexAllProfiles(options) {
  return indexOwners(OWNER_TYPE.profile, profilesRepository.listAllProfiles(), buildProfileText, options);
}

/** Drop every vector belonging to an owner (e.g. after a delete). */
function removeEmbedding(ownerType, ownerId) {
  return getVectorStore().deleteByOwner(ownerType, ownerId);
}

/** Index/config summary + per-table counts. Never touches the provider, so it
 * works even when the API key is missing. */
function getStats() {
  const store = getVectorStore();
  return {
    vectorStore: config.vectorStore,
    embeddingProvider: config.embeddingProvider,
    embeddingModel: config.embeddingModel,
    groups: store.stats(),
  };
}

// --- Non-blocking helpers used by the write endpoints -----------------------
// Embeddings must never slow down or break CRUD, so these swallow (and log)
// all errors, including a missing API key.

function scheduleJobEmbedding(job) {
  if (!config.embeddingAutoIndex || !job) return;
  indexJob(job).catch((error) =>
    logger.warn("Auto-index failed for job", { jobId: job.id, error: error.message }),
  );
}

function scheduleProfileEmbedding(profile) {
  if (!config.embeddingAutoIndex || !profile) return;
  indexProfile(profile).catch((error) =>
    logger.warn("Auto-index failed for profile", { profileId: profile.id, error: error.message }),
  );
}

function scheduleEmbeddingRemoval(ownerType, ownerId) {
  try {
    removeEmbedding(ownerType, ownerId);
  } catch (error) {
    logger.warn("Embedding cleanup failed", { ownerType, ownerId, error: error.message });
  }
}

module.exports = {
  indexJob,
  indexProfile,
  indexAllJobs,
  indexAllProfiles,
  removeEmbedding,
  getStats,
  scheduleJobEmbedding,
  scheduleProfileEmbedding,
  scheduleEmbeddingRemoval,
  OWNER_TYPE,
};
