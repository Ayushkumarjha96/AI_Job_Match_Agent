const { z } = require("zod");

/** Body schema for POST /embeddings/index (backfill / reindex). */
const indexEmbeddingsSchema = z.object({
  target: z.enum(["jobs", "profiles", "all"]).optional().default("all"),
  force: z.boolean().optional().default(false),
});

module.exports = { indexEmbeddingsSchema };
