const AppError = require("../utils/AppError");
const logger = require("../utils/logger");
const { getLlmProvider } = require("../llm");
const { extractedProfileSchema } = require("../validators/extractionValidator");

// One retry: a second pass with a stricter instruction often fixes a model that
// wrapped its JSON in prose or emitted a slightly off shape.
const MAX_ATTEMPTS = 2;

const SYSTEM_PROMPT = `You extract a structured candidate profile from a resume.
Return ONLY a JSON object (no markdown, no commentary) with exactly these keys:
"fullName", "email", "headline", "summary", "skills", "yearsExperience",
"seniority", "location", "education", "preferredLocations", "remoteOk",
"desiredSalaryMin", "desiredSalaryMax".
Rules:
- "skills": array of short skill names (e.g. "Node.js", "SQL").
- "education": array of one-line strings, e.g. "B.Sc. Computer Science, TU Berlin, 2016".
- "seniority": one of "intern", "junior", "mid", "senior", "lead".
- "yearsExperience": total years of professional experience as an integer.
- "preferredLocations": array of locations the candidate wants, if stated.
- "remoteOk": boolean, whether remote work is acceptable (default true if unstated).
- Use null for an unknown scalar and [] for an unknown array. Never invent facts.`;

/**
 * Pull the first JSON object out of a model response, tolerating surrounding
 * prose or ```json fences.
 */
function extractJsonObject(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("No JSON object found in the model output");
  }
  return JSON.parse(text.slice(start, end + 1));
}

/**
 * Resume text -> validated, structured profile data.
 *
 * The LLM response is untrusted: it is parsed and validated with Zod before it
 * reaches the database. Provider failures (502/503) propagate as-is; unusable
 * model output becomes a 422.
 */
async function extractProfileFromResume(resumeText) {
  const provider = getLlmProvider(); // throws 503 when the provider is unconfigured
  const baseUser = `Resume:\n"""\n${resumeText}\n"""`;

  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    const reminder =
      attempt === 1 ? "" : "\n\nYour previous reply was rejected. Reply with ONLY the JSON object.";
    const raw = await provider.complete({ system: SYSTEM_PROMPT, user: baseUser + reminder });

    try {
      const parsed = extractJsonObject(raw);
      const result = extractedProfileSchema.safeParse(parsed);

      if (result.success) {
        return { profile: result.data, attempts: attempt, model: provider.name };
      }

      lastError = new AppError("The model returned profile data that failed validation", 422, {
        issues: result.error.issues.map((issue) => ({
          field: issue.path.join(".") || "(root)",
          message: issue.message,
        })),
      });
      logger.warn("Resume extraction output failed schema validation", {
        attempt,
        model: provider.name,
      });
    } catch {
      lastError = new AppError("The model did not return valid JSON", 422, {
        raw: String(raw).slice(0, 500),
      });
      logger.warn("Resume extraction output was not valid JSON", { attempt, model: provider.name });
    }
  }

  throw lastError;
}

module.exports = { extractProfileFromResume };
