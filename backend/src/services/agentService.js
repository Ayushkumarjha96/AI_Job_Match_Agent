const config = require("../config");
const AppError = require("../utils/AppError");
const logger = require("../utils/logger");

const profilesRepository = require("../repositories/profilesRepository");
const embeddingService = require("../services/embeddingService");
const resumeExtractionService = require("../services/resumeExtractionService");

const { getTool, listTools, validateArgs } = require("../agent/tools");
const { createLlmPlanner, createHeuristicPlanner } = require("../agent/planners");
const { collectMatches, synthesizeAnswer } = require("../agent/summarize");

/**
 * Agent orchestration layer (Phase 5).
 *
 * Runs a bounded plan -> act -> observe loop:
 *   1. resolve the candidate (existing profile, or extract from raw resume text)
 *   2. ask the planner for the next action
 *   3. validate the arguments, run the tool, record the observation
 *   4. repeat until the planner finishes or the step budget runs out
 *
 * Tools are thin adapters over the Phase 1-4 repositories/services, so the agent
 * never duplicates search, filtering or embedding logic.
 */

const FALLBACK_MAX_STEPS = 6;

/** Candidate resolution — the "understand the resume/profile" part of the agent. */
async function resolveProfile({ profileId, resumeText }) {
  if (resumeText) {
    // Reuse the Phase 3 extractor: resume text -> validated profile -> stored -> embedded.
    const { profile: extracted, model, attempts } =
      await resumeExtractionService.extractProfileFromResume(resumeText);

    if (!extracted.fullName) {
      throw new AppError("Could not determine a candidate name from the resume", 422, [
        { field: "fullName", message: "Required (not found in the resume)" },
      ]);
    }

    let profile;
    try {
      profile = profilesRepository.createProfile({ ...extracted, resumeText });
    } catch (error) {
      if (/UNIQUE constraint failed: profiles\.email/.test(error.message)) {
        throw new AppError(`A profile with email ${extracted.email} already exists`, 409);
      }
      throw error;
    }

    let embedded = false;
    try {
      await embeddingService.indexProfile(profile);
      embedded = true;
    } catch (error) {
      logger.warn("Post-extraction embedding failed", { profileId: profile.id, error: error.message });
    }

    return { profile, created: true, extraction: { model, attempts, embedded } };
  }

  if (profileId !== undefined && profileId !== null) {
    const profile = profilesRepository.getProfileById(profileId);
    if (!profile) throw new AppError(`Profile ${profileId} not found`, 404);
    return { profile, created: false, extraction: null };
  }

  return { profile: null, created: false, extraction: null };
}

function resolvePlanner(explicit) {
  if (explicit) return explicit;
  if (config.agentPlanner === "heuristic") return createHeuristicPlanner();
  return createLlmPlanner();
}

async function runJobMatchAgent({
  request,
  profileId,
  resumeText,
  maxSteps,
  planner,
} = {}) {
  if (typeof request !== "string" || request.trim().length === 0) {
    throw new AppError("`request` is required", 400);
  }

  const startedAt = Date.now();
  const { profile, created, extraction } = await resolveProfile({ profileId, resumeText });

  const context = { profileId: profile ? profile.id : null };
  const scratchpad = [];
  const stepBudget =
    Number.isInteger(maxSteps) && maxSteps > 0 ? maxSteps : config.agentMaxSteps || FALLBACK_MAX_STEPS;

  let activePlanner = resolvePlanner(planner);
  let plannerName = activePlanner.name;
  let finalAnswer = null;
  let steps = 0;

  for (let step = 1; step <= stepBudget; step += 1) {
    steps = step;
    const planningInput = { request, profile, tools: listTools(), scratchpad, step, maxSteps: stepBudget };

    let action;
    try {
      action = await activePlanner.next(planningInput);
    } catch (error) {
      if (plannerName === "llm") {
        // Graceful degradation: the model may be unconfigured, rate-limited or
        // returning nonsense — fall back to the deterministic planner.
        logger.warn("LLM planner failed; falling back to the heuristic planner", {
          error: error.message,
        });
        activePlanner = createHeuristicPlanner();
        plannerName = "heuristic";
        try {
          action = await activePlanner.next(planningInput);
        } catch (fallbackError) {
          throw new AppError(`Agent planner failed: ${fallbackError.message}`, 502);
        }
      } else {
        throw error instanceof AppError
          ? error
          : new AppError(`Agent planner failed: ${error.message}`, 502);
      }
    }

    if (!action || action.type === "final") {
      finalAnswer = action && action.answer ? action.answer : null;
      break;
    }

    if (action.type !== "tool") {
      scratchpad.push({
        step,
        tool: null,
        args: null,
        ok: false,
        error: `Planner returned an unsupported action: ${String(action.type)}`,
      });
      continue;
    }

    const tool = getTool(action.tool);
    if (!tool) {
      scratchpad.push({
        step,
        tool: action.tool,
        args: action.args ?? null,
        ok: false,
        error: `Unknown tool: ${action.tool}`,
        availableTools: listTools().map((item) => item.name),
      });
      continue;
    }

    const validated = validateArgs(tool, action.args);
    if (!validated.ok) {
      scratchpad.push({
        step,
        tool: tool.name,
        args: action.args ?? null,
        ok: false,
        error: "Invalid tool arguments",
        issues: validated.issues,
      });
      continue;
    }

    try {
      const observation = await tool.run(validated.args, context);
      scratchpad.push({ step, tool: tool.name, args: validated.args, ok: true, observation });
    } catch (error) {
      // A failing tool must not abort the run — record it and let the agent adapt.
      scratchpad.push({
        step,
        tool: tool.name,
        args: validated.args,
        ok: false,
        error: error.message,
        status: error.statusCode ?? 500,
        details: error.details,
      });
    }
  }

  const matches = collectMatches(scratchpad);
  const answer = finalAnswer ?? synthesizeAnswer({ request, profile, matches, scratchpad });
  const embeddingModel =
    scratchpad.find((entry) => entry.ok && entry.observation?.embeddingModel)?.observation
      .embeddingModel ?? null;

  return {
    answer,
    matches,
    profileId: profile ? profile.id : null,
    profileCreated: created,
    extraction,
    planner: plannerName,
    steps,
    toolCalls: scratchpad.map((entry) => ({
      step: entry.step,
      tool: entry.tool,
      args: entry.args,
      ok: entry.ok,
      error: entry.error,
      issues: entry.issues,
    })),
    embeddingModel,
    durationMs: Date.now() - startedAt,
  };
}

module.exports = { runJobMatchAgent, resolveProfile, FALLBACK_MAX_STEPS };
