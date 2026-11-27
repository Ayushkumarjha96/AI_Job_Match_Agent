const { z } = require("zod");
const { EMPLOYMENT_TYPES, SENIORITY_LEVELS } = require("../constants");

const isoDateString = z
  .string()
  .refine((value) => !Number.isNaN(Date.parse(value)), { message: "Invalid ISO date string" });

const skills = z.array(z.string().min(1)).max(50);

/**
 * Base object schema (no refinements, no defaults).
 * Defaults are intentionally omitted so a PATCH built with .partial() never
 * overwrites an omitted field, and so DB column defaults still apply on insert.
 */
const jobBaseSchema = z.object({
  title: z.string().min(2).max(200),
  company: z.string().min(1).max(200),
  description: z.string().min(10).max(20000),
  location: z.string().max(200).optional(),
  remote: z.boolean().optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
  seniority: z.enum(SENIORITY_LEVELS).optional(),
  salaryMin: z.number().int().nonnegative().optional(),
  salaryMax: z.number().int().nonnegative().optional(),
  salaryCurrency: z.string().length(3).optional(),
  skills: skills.optional(),
  postedAt: isoDateString.optional(),
  source: z.string().max(100).optional(),
});

// Cross-field check, applied after .partial() because Zod 4 forbids
// .partial() on a schema that already contains refinements.
const salaryOrderIsValid = (data) =>
  data.salaryMin === undefined ||
  data.salaryMax === undefined ||
  data.salaryMax >= data.salaryMin;

const salaryOrderIssue = {
  message: "salaryMax must be greater than or equal to salaryMin",
  path: ["salaryMax"],
};

/** Body schema for POST /jobs. */
const createJobSchema = jobBaseSchema.refine(salaryOrderIsValid, salaryOrderIssue);

/** Body schema for PATCH /jobs/:id — same fields, all optional. */
const updateJobSchema = jobBaseSchema.partial().refine(salaryOrderIsValid, salaryOrderIssue);

/** Query schema for GET /jobs — all values arrive as strings and get coerced. */
const listJobsQuerySchema = z.object({
  search: z.string().min(1).optional(),
  location: z.string().min(1).optional(),
  remote: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  seniority: z.enum(SENIORITY_LEVELS).optional(),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional(),
  minSalary: z.coerce.number().int().nonnegative().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

module.exports = { createJobSchema, updateJobSchema, listJobsQuerySchema };
