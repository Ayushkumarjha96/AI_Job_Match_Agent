const OpenAI = require("openai");

const config = require("../config");
const AppError = require("../utils/AppError");

// The embeddings endpoint accepts an array input; keep batches modest.
const BATCH_SIZE = 100;

/**
 * OpenAI embeddings provider.
 * Implements the provider contract: { name, dimensions, embed(texts), embedOne(text) }.
 * The API key is read from the environment only (never hard-coded).
 */
function createOpenAIProvider() {
  if (!config.openaiApiKey) {
    throw new AppError(
      "OPENAI_API_KEY is not configured. Add it to your .env file to generate embeddings.",
      503,
    );
  }

  const client = new OpenAI({ apiKey: config.openaiApiKey });
  const model = config.embeddingModel;
  const requestedDims = config.embeddingDimensions;

  async function embed(texts) {
    const input = texts.map((text) => (text && text.trim() ? text.trim() : " "));
    const vectors = [];

    try {
      for (let i = 0; i < input.length; i += BATCH_SIZE) {
        const response = await client.embeddings.create({
          model,
          input: input.slice(i, i + BATCH_SIZE),
          ...(requestedDims ? { dimensions: requestedDims } : {}),
        });
        // The API returns embeddings in the same order as the input batch.
        for (const item of response.data) vectors.push(item.embedding);
      }
    } catch (error) {
      // Surface provider failures as an operational error (upstream failure).
      throw new AppError(`OpenAI embedding request failed: ${error.message}`, 502);
    }

    return vectors;
  }

  return {
    name: `openai:${model}`,
    dimensions: requestedDims || 1536,
    embed,
    async embedOne(text) {
      const [vector] = await embed([text]);
      return vector;
    },
  };
}

module.exports = createOpenAIProvider;
