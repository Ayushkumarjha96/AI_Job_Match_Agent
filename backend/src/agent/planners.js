const AppError = require("../utils/AppError");
const { getLlmProvider } = require("../llm");

const { AGENT_SYSTEM_PROMPT, buildPlanningPrompt, parsePlannerResponse } = require("./prompts");

/**
 * Planners decide the agent's next action. Two implementations share one
 * contract:  next(context) -> { type: "tool", tool, args } | { type: "final", answer? }
 *
 *  - llm:       the model chooses the tool (real agentic loop)
 *  - heuristic: deterministic fallback used offline, in tests, and whenever the
 *               LLM planner fails — it performs the same work a careful agent
 *               would do, just without the model in the loop.
 */

/**
 * LLM-backed planner. The provider contract is single-shot, so the running
 * transcript is re-rendered into the user message each turn.
 */
function createLlmPlanner({ provider } = {}) {
  return {
    name: "llm",
    async next(context) {
      const llm = provider ?? getLlmProvider(); // throws 503 when unconfigured
      const raw = await llm.complete({
        system: AGENT_SYSTEM_PROMPT,
        user: buildPlanningPrompt(context),
      });

      const decision = parsePlannerResponse(raw);
      if (decision.final !== undefined) return { type: "final", answer: decision.final };
      return { type: "tool", tool: decision.tool, args: decision.args };
    },
  };
}

/** Newest tool result list on the scratchpad (ranked results, then searches). */
function latestResults(scratchpad) {
  for (let index = scratchpad.length - 1; index >= 0; index -= 1) {
    const entry = scratchpad[index];
    if (entry.ok && Array.isArray(entry.observation?.results) && entry.observation.results.length) {
      return entry.observation.results;
    }
  }
  return [];
}

/**
 * Deterministic planner: match -> enrich the top hit -> finish.
 * It never calls update_profile (a destructive action should be user-driven),
 * so it is safe as an automatic fallback.
 */
function createHeuristicPlanner() {
  return {
    name: "heuristic",
    async next({ request, profile, scratchpad }) {
      const alreadyRan = (tool) => scratchpad.some((entry) => entry.ok && entry.tool === tool);

      if (profile) {
        if (!alreadyRan("rank_jobs_for_profile")) {
          return { type: "tool", tool: "rank_jobs_for_profile", args: { limit: 5 } };
        }
        const top = latestResults(scratchpad)[0];
        if (top && !alreadyRan("get_job_details")) {
          return { type: "tool", tool: "get_job_details", args: { jobId: top.id } };
        }
        return { type: "final" };
      }

      if (!alreadyRan("search_jobs_semantically")) {
        return { type: "tool", tool: "search_jobs_semantically", args: { query: request, limit: 5 } };
      }

      const top = latestResults(scratchpad)[0];
      if (top && !alreadyRan("get_job_details")) {
        return { type: "tool", tool: "get_job_details", args: { jobId: top.id } };
      }

      return { type: "final" };
    },
  };
}

module.exports = { createLlmPlanner, createHeuristicPlanner, latestResults };
