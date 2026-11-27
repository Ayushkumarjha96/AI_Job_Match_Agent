const { z } = require("zod");
const { SENIORITY_LEVELS } = require("../constants");

/**
 * LLMs frequently emit null / "" for unknown fields. Normalise those to
 * `undefined` so optional fields stay absent instead of becoming null.
 */
const blankToUndefined = (value) =>
  value === null || value === undefined || (typeof value === "string" && value.trim() === "")
    ? undefined
    : value;

const optionalString = (max) =>
  z.preprocess(blankToUndefined, z.string().trim().min(1).max(max).optional());

/** Numeric strings ("7") are coerced; anything non-numeric fails validation. */
const optionalInt = (min, max) =>
  z.preprocess((value) => {
    const cleaned = blankToUndefined(value);
    return typeof cleaned === "string" ? Number(cleaned) : cleaned;
  }, z.number().int().min(min).max(max).optional());

const optionalBoolean = z.preprocess((value) => {
  const cleaned = blankToUndefined(value);
  if (typeof cleaned === "string") {
    const text = cleaned.toLowerCase();
    if (["true", "yes", "y", "1"].includes(text)) return true;
    if (["false", "no", "n", "0"].includes(text)) return false;
  }
  return cleaned;
}, z.boolean().optional());

const optionalEnum = (values) => z.preprocess(blankToUndefined, z.enum(values).optional());

/** Array of strings, trimmed + de-duplicated (order preserved). */
const optionalStringArray = (max) =>
  z.preprocess(
    blankToUndefined,
    z
      .array(z.string().trim().min(1))
      .max(max)
      .transform((items) => [...new Set(items)])
      .optional(),
  );

/**
 * The contract the LLM output must satisfy — the LLM is untrusted input, so it
 * is validated exactly like a request body. Every field is optional because a
 * resume may not contain it ("incomplete" input is valid, just sparser).
 */
const extractedProfileSchema = z
  .object({
    fullName: optionalString(120),
    email: z.preprocess(blankToUndefined, z.string().email().optional()),
    headline: optionalString(160),
    summary: optionalString(2000),
    skills: optionalStringArray(100),
    yearsExperience: optionalInt(0, 60),
    seniority: optionalEnum(SENIORITY_LEVELS),
    location: optionalString(200),
    education: optionalStringArray(20),
    preferredLocations: optionalStringArray(20),
    remoteOk: optionalBoolean,
    desiredSalaryMin: optionalInt(0, 100000000),
    desiredSalaryMax: optionalInt(0, 100000000),
  })
  .refine(
    (data) =>
      data.desiredSalaryMin === undefined ||
      data.desiredSalaryMax === undefined ||
      data.desiredSalaryMax >= data.desiredSalaryMin,
    { message: "desiredSalaryMax must be greater than or equal to desiredSalaryMin", path: ["desiredSalaryMax"] },
  );

/** Body schema for POST /profiles/extract. */
const extractResumeSchema = z.object({
  resumeText: z
    .string()
    .trim()
    .min(30, "resumeText is too short to be a valid resume (min 30 characters)")
    .max(20000),
  // Optional explicit overrides; take precedence over what the LLM extracts.
  fullName: z.string().trim().min(1).max(120).optional(),
  email: z.string().email().optional(),
});

module.exports = { extractedProfileSchema, extractResumeSchema };
