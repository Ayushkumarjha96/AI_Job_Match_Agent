const { z } = require("zod");

/**
 * Body schema for POST /agent/run.
 *
 * The agent needs a goal plus a candidate to match: either an existing
 * `profileId` or raw `resumeText` (which is extracted into a new profile using
 * the Phase 3 pipeline). Passing both is rejected to keep the behaviour obvious.
 */
const agentRunSchema = z
  .object({
    request: z.string().trim().min(3, "request is too short").max(2000),
    profileId: z.number().int().positive().optional(),
    resumeText: z
      .string()
      .trim()
      .min(30, "resumeText is too short to be a valid resume (min 30 characters)")
      .max(20000)
      .optional(),
    maxSteps: z.number().int().min(1).max(12).optional(),
  })
  .refine((data) => !(data.resumeText && data.profileId), {
    message: "Provide either `profileId` or `resumeText`, not both",
    path: ["resumeText"],
  });

module.exports = { agentRunSchema };
