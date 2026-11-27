const config = require("../config");
const AppError = require("../utils/AppError");

const createOpenAIProvider = require("./openaiProvider");
const createLocalProvider = require("./localProvider");
const contentBuilder = require("./contentBuilder");

// Lazily created and cached: the OpenAI provider throws if the key is missing,
// so construction must only happen when an embedding is actually requested.
let provider = null;

/**
 * Resolve the configured embedding provider.
 * Swap providers by changing EMBEDDING_PROVIDER — nothing else imports the
 * concrete implementations.
 */
function getEmbeddingProvider() {
  if (provider) return provider;

  switch (config.embeddingProvider) {
    case "openai":
      provider = createOpenAIProvider();
      break;
    case "local":
      provider = createLocalProvider();
      break;
    default:
      throw new AppError(`Unknown EMBEDDING_PROVIDER: ${config.embeddingProvider}`, 500);
  }

  return provider;
}

module.exports = { getEmbeddingProvider, ...contentBuilder };
