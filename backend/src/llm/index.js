const config = require("../config");
const logger = require("../utils/logger");
const AppError = require("../utils/AppError");

const createOpenAIProvider = require("./openaiProvider");
const createOpenRouterProvider = require("./openrouterProvider");
const createOllamaProvider = require("./ollamaProvider");
const createMockProvider = require("./mockProvider");

// Lazily created and cached: a provider throws when it is misconfigured (e.g.
// missing API key, unreachable Ollama), so construction must only happen when
// the LLM is actually needed.
let provider = null;

/**
 * Resolve the configured LLM provider.
 * Swap providers by changing LLM_PROVIDER — nothing else imports the concrete
 * implementations.
 */
function getLlmProvider() {
  if (provider) return provider;

  switch (config.llmProvider) {
    case "openrouter":
      provider = createOpenRouterProvider();
      break;
    case "openai":
      provider = createOpenAIProvider();
      break;
    case "ollama":
      provider = createOllamaProvider();
      break;
    case "mock":
      logger.warn("LLM_PROVIDER=mock is active — extraction returns canned test data");
      provider = createMockProvider();
      break;
    default:
      throw new AppError(`Unknown LLM_PROVIDER: ${config.llmProvider}`, 500);
  }

  return provider;
}

module.exports = { getLlmProvider };
