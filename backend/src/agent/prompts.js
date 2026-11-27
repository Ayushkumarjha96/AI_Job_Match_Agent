const { z } = require("zod");

const AppError = require("../utils/AppError");

/**
 * Prompting + response validation for the LLM planner.
 *
 * The provider contract is single-shot ({system, user} -> text), so the whole
 * agent history is rendered into the user message on every turn. The model's
 * reply (an action) is untrusted and is validated with Zod before it is acted
 * on — exactly like a request body.
 */

const AGENT_SYSTEM_PROMPT = `You are the planning brain of an AI job-matching agent.
On every turn you either call exactly ONE tool or finish with a final answer.
Reply with ONLY a JSON object — no prose, no markdown fences — in one of these shapes:
  {"tool": "<tool name>", "args": { ... }}
  {"final": "<answer for the user>"}

How to work:
1. If the request has a candidate profile, start with "rank_jobs_for_profile" — it is the primary matching tool.
2. If there is no profile, or the user asks about a new kind of role, use "search_jobs_semantically" with a description of the role.
3. Use "filter_jobs" for hard constraints (remote only, minimum salary, seniority, location).
4. Use "get_job_details" to pull the full description of a specific job before recommending it.
5. Use "update_profile" only when the user explicitly asks to change their profile.

Rules:
- Call at most one tool per turn. Never invent a tool name.
- Base the final answer only on tool results; never invent jobs, salaries or skills.
- When you have results, write a concise final answer (3-6 sentences) naming the best jobs, their match
  score, and WHY they match (shared skills, seniority, location, salary). Mention the profile you matched against.
- If a tool fails, read the error and either try a different tool or explain the problem in the final answer.`;

/** The model's action, validated before use. */
const plannerActionSchema = z
  .object({
    tool: z.string().min(1).optional(),
    args: z.record(z.string(), z.unknown()).optional(),
    final: z.string().min(1).optional(),
  })
  .refine((action) => Boolean(action.final) !== Boolean(action.tool), {
    message: "provide exactly one of `tool` or `final`",
  });

function formatDesiredSalary(profile) {
  if (profile.desiredSalaryMin == null && profile.desiredSalaryMax == null) return "not stated";
  return `${profile.desiredSalaryMin ?? "?"}-${profile.desiredSalaryMax ?? "?"}`;
}

/** Compress one tool result into a short line so the prompt stays small. */
function summarizeObservation(observation) {
  if (!observation || typeof observation !== "object") return String(observation).slice(0, 300);

  if (Array.isArray(observation.results)) {
    const top = observation.results.slice(0, 5).map((job) => {
      const score = job.matchPercent ?? Math.round(Number(job.score ?? 0) * 100);
      const matched = job.matchedSkills?.length ? `, matched: ${job.matchedSkills.join("/")}` : "";
      return `#${job.id} ${job.title} @ ${job.company} (score ${score}, skills: ${(job.skills ?? []).slice(0, 6).join("/") || "none"}${matched})`;
    });
    return `${observation.count} result(s); top: ${top.join(" | ") || "none"}`;
  }

  if (observation.job) {
    const job = observation.job;
    return `job #${job.id}: ${job.title} @ ${job.company}; ${job.location ?? "location n/a"}; ` +
      `${job.seniority ?? "seniority n/a"}; skills: ${(job.skills ?? []).join("/") || "none"}`;
  }

  if (observation.profile) {
    const profile = observation.profile;
    return `profile #${profile.id}: ${profile.fullName}; skills: ${(profile.skills ?? []).join("/") || "none"}`;
  }

  return JSON.stringify(observation).slice(0, 300);
}

/** Render the full planning context (goal + tool belt + history) for one turn. */
function buildPlanningPrompt({ request, profile, tools, scratchpad, step, maxSteps }) {
  const profileLine = profile
    ? `Active profile #${profile.id}: ${profile.fullName}` +
      `${profile.headline ? ` — ${profile.headline}` : ""}; ` +
      `skills: ${(profile.skills ?? []).join(", ") || "none listed"}; ` +
      `seniority: ${profile.seniority ?? "unknown"}; ` +
      `location: ${profile.location ?? "unknown"}; ` +
      `remote ok: ${profile.remoteOk ? "yes" : "no"}; ` +
      `desired salary: ${formatDesiredSalary(profile)}.`
    : "No profile is attached to this request.";

  const toolLines = tools
    .map((tool) => `- ${tool.name}: ${tool.description}`)
    .join("\n");

  const history = scratchpad.length
    ? scratchpad
        .map((entry) => {
          const head = `Step ${entry.step}: ${entry.tool ?? "(invalid action)"}(${JSON.stringify(entry.args ?? {})})`;
          if (!entry.ok) return `${head} -> ERROR ${entry.error}`;
          return `${head} -> ${summarizeObservation(entry.observation)}`;
        })
        .join("\n")
    : "(no tool calls yet)";

  return [
    `USER REQUEST: ${request}`,
    profileLine,
    "",
    "AVAILABLE TOOLS:",
    toolLines,
    "",
    "HISTORY:",
    history,
    "",
    `This is turn ${step} of at most ${maxSteps}. Reply with the next action JSON only.`,
  ].join("\n");
}

/**
 * Parse the planner's reply into { tool, args } | { final }.
 * Tolerates surrounding prose / ```json fences, then validates the shape.
 */
function parsePlannerResponse(raw) {
  const text = typeof raw === "string" ? raw : "";
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");

  if (start === -1 || end === -1 || end <= start) {
    throw new AppError("Agent planner did not return a JSON object", 422, {
      raw: text.slice(0, 300),
    });
  }

  let parsed;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new AppError("Agent planner returned invalid JSON", 422, { raw: text.slice(0, 300) });
  }

  const result = plannerActionSchema.safeParse(parsed);
  if (!result.success) {
    throw new AppError("Agent planner returned an unusable action", 422, {
      issues: result.error.issues.map((issue) => ({
        field: issue.path.join(".") || "(root)",
        message: issue.message,
      })),
    });
  }

  if (result.data.final !== undefined) return { final: result.data.final.trim() };
  return { tool: result.data.tool, args: result.data.args ?? {} };
}

module.exports = {
  AGENT_SYSTEM_PROMPT,
  plannerActionSchema,
  buildPlanningPrompt,
  parsePlannerResponse,
  summarizeObservation,
};
