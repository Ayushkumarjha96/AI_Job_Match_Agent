const { z } = require("zod");
const { EMPLOYMENT_TYPES, SENIORITY_LEVELS } = require("../constants");

/** Structured (non-semantic) filters combined with the vector ranking. */
const jobFiltersSchema = z.object({
  location: z.string().min(1).optional(),
  remote: z.boolean().optional(),
  seniority: z.enum(SENIORITY_LEVELS).optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
  minSalary: z.number().int().nonnegative().optional(),
});

/**
 * Body schema for POST /search/semantic.
 * Exactly one of `query` (free text) or `profileId` (search by profile) is
 * required — enforced after object creation, since Zod 4 forbids refinements
 * alongside some modifiers.
 */
const semanticSearchSchema = z
  .object({
    query: z.string().min(1).max(1000).optional(),
    profileId: z.number().int().positive().optional(),
    limit: z.number().int().min(1).max(50).optional().default(10),
    minScore: z.number().min(0).max(1).optional(),
    filters: jobFiltersSchema.optional(),
  })
  .refine((data) => Boolean(data.query) !== Boolean(data.profileId), {
    message: "Provide exactly one of `query` or `profileId`",
    path: ["query"],
  });

module.exports = { semanticSearchSchema, jobFiltersSchema };
