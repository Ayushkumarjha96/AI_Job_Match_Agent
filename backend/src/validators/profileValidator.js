const { z } = require("zod");
const { SENIORITY_LEVELS } = require("../constants");

const stringArray = z.array(z.string().min(1));

/** Base object schema (no refinements, no defaults) — see jobValidator for rationale. */
const profileBaseSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email().optional(),
  headline: z.string().max(160).optional(),
  summary: z.string().max(2000).optional(),
  resumeText: z.string().max(20000).optional(),
  location: z.string().max(200).optional(),
  skills: stringArray.max(80).optional(),
  education: stringArray.max(20).optional(),
  yearsExperience: z.number().int().min(0).max(60).optional(),
  seniority: z.enum(SENIORITY_LEVELS).optional(),
  preferredLocations: stringArray.max(20).optional(),
  remoteOk: z.boolean().optional(),
  desiredSalaryMin: z.number().int().nonnegative().optional(),
  desiredSalaryMax: z.number().int().nonnegative().optional(),
});

const salaryOrderIsValid = (data) =>
  data.desiredSalaryMin === undefined ||
  data.desiredSalaryMax === undefined ||
  data.desiredSalaryMax >= data.desiredSalaryMin;

const salaryOrderIssue = {
  message: "desiredSalaryMax must be greater than or equal to desiredSalaryMin",
  path: ["desiredSalaryMax"],
};

/** Body schema for POST /profiles. */
const createProfileSchema = profileBaseSchema.refine(salaryOrderIsValid, salaryOrderIssue);

/** Body schema for PATCH /profiles/:id — same fields, all optional. */
const updateProfileSchema = profileBaseSchema.partial().refine(salaryOrderIsValid, salaryOrderIssue);

/** Query schema for GET /profiles. */
const listProfilesQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  offset: z.coerce.number().int().min(0).optional().default(0),
});

module.exports = { createProfileSchema, updateProfileSchema, listProfilesQuerySchema };
