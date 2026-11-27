const embeddingService = require("../services/embeddingService");

/** POST /embeddings/index — (re)embed jobs and/or profiles. */
async function indexEmbeddings(req, res) {
  const { target, force } = req.body;
  const results = [];

  if (target === "jobs" || target === "all") {
    results.push(await embeddingService.indexAllJobs({ force }));
  }
  if (target === "profiles" || target === "all") {
    results.push(await embeddingService.indexAllProfiles({ force }));
  }

  res.json({ data: results });
}

/** GET /embeddings/stats — counts per owner type/model + active configuration. */
function getStats(req, res) {
  res.json({ data: embeddingService.getStats() });
}

module.exports = { indexEmbeddings, getStats };
