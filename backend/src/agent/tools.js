const { z } = require("zod");

const jobsRepository = require("../repositories/jobsRepository");
const profilesRepository = require("../repositories/profilesRepository");
const semanticSearchService = require("../services/semanticSearchService");
const embeddingService = require("../services/embeddingService");
const { updateProfileSchema } = require("../validators/profileValidator");
const { EMPLOYMENT_TYPES, SENIORITY_LEVELS } = require("../constants");
const AppError = require("../utils/AppError");

const { annotateMatches } = require("./ranking");

/**
 * The agent's tool belt.
 *
 * Every capability the agent can use is declared here exactly once: a name, a
 * human/LLM-readable description, a Zod schema for its arguments, and a handler
 * that calls the *existing* Phase 2/3 services. Nothing is re-implemented — the
 * tools are thin, validated adapters over the REST layer's own logic.
 *
 * Argument schemas deliberately coerce ("20" -> 20, "true" -> true) because the
 * arguments come from an LLM, which is untrusted input.
 */

// --- loose coercions for LLM-supplied arguments -----------------------------

const blankToUndefined = (value) =>
  value === null || value === undefined || (typeof value === "string" && value.trim() === "")
    ? undefined
    : value;

/** Accept "20" as well as 20; anything non-numeric stays as-is so Zod rejects it. */
const coerceNumber = (value) => {
  const cleaned = blankToUndefined(value);
  if (typeof cleaned === "string" && !Number.isNaN(Number(cleaned))) return Number(cleaned);
  return cleaned;
};

/** Accept "true"/"yes"/1 as well as real booleans. */
const coerceBoolean = (value) => {
  const cleaned = blankToUndefined(value);
  if (typeof cleaned === "string") {
    const text = cleaned.toLowerCase();
    if (["true", "yes", "y", "1"].includes(text)) return true;
    if (["false", "no", "n", "0"].includes(text)) return false;
  }
  return cleaned;
};

const intField = (min, max) => z.preprocess(coerceNumber, z.number().int().min(min).max(max));
const optionalIntField = (min, max) =>
  z.preprocess(coerceNumber, z.number().int().min(min).max(max).optional());
const optionalBoolField = z.preprocess(coerceBoolean, z.boolean().optional());
const ratioField = z.preprocess(coerceNumber, z.number().min(0).max(1));

/** Same shape as the semantic-search filters, but tolerant of model output. */
const jobFiltersSchema = z.object({
  location: z.string().min(1).optional(),
  remote: optionalBoolField,
  seniority: z.enum(SENIORITY_LEVELS).optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
  minSalary: optionalIntField(0, 100000000),
});

function defineTool({ name, description, inputSchema, run }) {
  return Object.freeze({ name, description, inputSchema, run });
}

// --- tools ------------------------------------------------------------------

const searchJobsSemantically = defineTool({
  name: "search_jobs_semantically",
  description:
    "Rank jobs by semantic similarity to a free-text description of what the candidate wants " +
    "(vector search over the job embeddings). Use this when there is no stored profile, or to explore " +
    "a brand-new kind of role. Optional filters narrow the candidate set before ranking.",
  inputSchema: z.object({
    query: z.string().min(1).max(1000),
    limit: optionalIntField(1, 50),
    minScore: ratioField.optional(),
    filters: jobFiltersSchema.optional(),
  }),
  async run(args) {
    const result = await semanticSearchService.semanticSearchJobs({
      query: args.query,
      limit: args.limit ?? 10,
      minScore: args.minScore,
      filters: args.filters ?? {},
    });

    return {
      tool: "search_jobs_semantically",
      mode: result.mode,
      embeddingModel: result.model,
      count: result.items.length,
      results: result.items,
    };
  },
});

const filterJobs = defineTool({
  name: "filter_jobs",
  description:
    "List jobs using exact structured criteria (location, remote, seniority, employment type, minimum " +
    'salary, keyword). Use for hard constraints such as "remote only", "senior level" or "at least $150k".',
  inputSchema: z.object({
    search: z.string().min(1).optional(),
    location: z.string().min(1).optional(),
    remote: optionalBoolField,
    seniority: z.enum(SENIORITY_LEVELS).optional(),
    employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
    minSalary: optionalIntField(0, 100000000),
    limit: optionalIntField(1, 100),
    offset: optionalIntField(0, 100000),
  }),
  run(args) {
    const { total, items } = jobsRepository.listJobs({
      ...args,
      limit: args.limit ?? 20,
      offset: args.offset ?? 0,
    });

    return { tool: "filter_jobs", total, count: items.length, results: items };
  },
});

const getJobDetails = defineTool({
  name: "get_job_details",
  description:
    "Fetch the complete record for a single job by id (full description, salary, skills, location). " +
    "Use this to inspect and explain one specific match before recommending it.",
  inputSchema: z.object({ jobId: intField(1, 1000000000) }),
  run(args) {
    const job = jobsRepository.getJobById(args.jobId);
    if (!job) throw new AppError(`Job ${args.jobId} not found`, 404);
    return { tool: "get_job_details", job };
  },
});

const getProfile = defineTool({
  name: "get_profile",
  description:
    "Look up a stored candidate profile by id (skills, experience, seniority, location, preferences). " +
    "Omit profileId to use the profile attached to this request.",
  inputSchema: z.object({ profileId: optionalIntField(1, 1000000000) }),
  run(args, ctx) {
    const profileId = args.profileId ?? ctx.profileId;
    if (!profileId) throw new AppError("No profileId given and this request has no active profile", 400);

    const profile = profilesRepository.getProfileById(profileId);
    if (!profile) throw new AppError(`Profile ${profileId} not found`, 404);
    return { tool: "get_profile", profile };
  },
});

const rankJobsForProfile = defineTool({
  name: "rank_jobs_for_profile",
  description:
    "Primary matching tool. Ranks jobs against a candidate profile using the profile embedding, then " +
    "blends in explicit skill overlap. Returns each job with matchScore, its similarity score and the " +
    "skills the profile shares with the job. Requires a profile (or the request's active profile).",
  inputSchema: z.object({
    profileId: optionalIntField(1, 1000000000),
    limit: optionalIntField(1, 50),
    minScore: ratioField.optional(),
    filters: jobFiltersSchema.optional(),
  }),
  async run(args, ctx) {
    const profileId = args.profileId ?? ctx.profileId;
    if (!profileId) throw new AppError("No profileId given and this request has no active profile", 400);

    const profile = profilesRepository.getProfileById(profileId);
    if (!profile) throw new AppError(`Profile ${profileId} not found`, 404);

    const result = await semanticSearchService.semanticSearchJobs({
      profileId,
      limit: args.limit ?? 10,
      minScore: args.minScore,
      filters: args.filters ?? {},
    });

    return {
      tool: "rank_jobs_for_profile",
      profileId,
      embeddingModel: result.model,
      count: result.items.length,
      results: annotateMatches(profile, result.items),
    };
  },
});

const updateProfile = defineTool({
  name: "update_profile",
  description:
    "Change fields on the candidate profile (skills, location, remoteOk, desired salary, headline, " +
    "summary, seniority, ...). Only the fields you pass are modified, and the profile embedding is " +
    "regenerated. Use only when the user explicitly asks to change their profile.",
  inputSchema: z
    .object({
      profileId: optionalIntField(1, 1000000000),
      patch: updateProfileSchema,
    })
    .refine((data) => Object.keys(data.patch ?? {}).length > 0, {
      message: "patch must contain at least one field to update",
      path: ["patch"],
    }),
  run(args, ctx) {
    const profileId = args.profileId ?? ctx.profileId;
    if (!profileId) throw new AppError("No profileId given and this request has no active profile", 400);

    const profile = profilesRepository.updateProfile(profileId, args.patch);
    if (!profile) throw new AppError(`Profile ${profileId} not found`, 404);

    embeddingService.scheduleProfileEmbedding(profile); // best effort, never blocks

    return {
      tool: "update_profile",
      profileId,
      updatedFields: Object.keys(args.patch),
      profile,
    };
  },
});

// --- registry ---------------------------------------------------------------

const TOOLS = [
  searchJobsSemantically,
  rankJobsForProfile,
  filterJobs,
  getJobDetails,
  getProfile,
  updateProfile,
];

const TOOL_NAMES = TOOLS.map((tool) => tool.name);
const TOOL_MAP = new Map(TOOLS.map((tool) => [tool.name, tool]));

function getTool(name) {
  return TOOL_MAP.get(name) ?? null;
}

/** JSON-schema view of the tool belt — shown to the LLM planner and via GET /agent/tools. */
function listTools() {
  return TOOLS.map((tool) => {
    let parameters = null;
    try {
      parameters = z.toJSONSchema(tool.inputSchema);
    } catch {
      parameters = null; // some Zod wrappers cannot be expressed as JSON Schema
    }
    return { name: tool.name, description: tool.description, parameters };
  });
}

/**
 * Validate LLM-supplied arguments against a tool's schema.
 * Returns issues instead of throwing so the agent can feed the error back to the
 * model and let it self-correct.
 */
function validateArgs(tool, args) {
  const result = tool.inputSchema.safeParse(args ?? {});

  if (result.success) return { ok: true, args: result.data };

  return {
    ok: false,
    issues: result.error.issues.map((issue) => ({
      field: issue.path.join(".") || "(root)",
      message: issue.message,
    })),
  };
}

module.exports = {
  TOOLS,
  TOOL_NAMES,
  getTool,
  listTools,
  validateArgs,
  jobFiltersSchema,
};
