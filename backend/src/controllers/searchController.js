const semanticSearchService = require("../services/semanticSearchService");

/** POST /search/semantic — rank jobs by semantic similarity to a query or profile. */
async function semanticSearch(req, res) {
  const { query, profileId, limit, minScore, filters } = req.body;

  const result = await semanticSearchService.semanticSearchJobs({
    query,
    profileId,
    limit,
    minScore,
    filters,
  });

  res.json({
    data: result.items,
    meta: {
      count: result.items.length,
      limit,
      mode: result.mode,
      filtered: result.filtered,
      model: result.model,
    },
  });
}

module.exports = { semanticSearch };
