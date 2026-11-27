const agentService = require("../services/agentService");
const { listTools } = require("../agent/tools");

/** GET /agent/tools — the agent's tool belt (name, description, JSON schema). */
function getTools(req, res) {
  res.json({ data: listTools() });
}

/**
 * POST /agent/run
 * Natural-language job-search request (plus a profile or resume) -> agent loop
 * -> answer + ranked matches + the tool calls it made.
 */
async function run(req, res) {
  const { request, profileId, resumeText, maxSteps } = req.body;

  const result = await agentService.runJobMatchAgent({ request, profileId, resumeText, maxSteps });

  res.json({
    data: {
      answer: result.answer,
      matches: result.matches,
      profileId: result.profileId,
      profileCreated: result.profileCreated,
      extraction: result.extraction,
      toolCalls: result.toolCalls,
    },
    meta: {
      planner: result.planner,
      steps: result.steps,
      toolCallCount: result.toolCalls.length,
      embeddingModel: result.embeddingModel,
      durationMs: result.durationMs,
    },
  });
}

module.exports = { getTools, run };
