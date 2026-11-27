const OpenAI = require("openai");

const config = require("../config");
const AppError = require("../utils/AppError");

/**
 * OpenAI chat-completions provider.
 * Contract: { name, complete({ system, user }) => Promise<string> } — returns
 * the raw text (expected to be a JSON object, enforced by the caller).
 * The API key comes from the environment only.
 */
function createOpenAIProvider() {
  if (!config.openaiApiKey) {
    throw new AppError(
      "OPENAI_API_KEY is not configured. Add it to your .env file to run resume extraction.",
      503,
    );
  }

  const client = new OpenAI({ apiKey: config.openaiApiKey });
  const model = config.llmModel;

  async function complete({ system, user }) {
    try {
      const response = await client.chat.completions.create({
        model,
        // Deterministic output; JSON mode makes the response parseable.
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      });
      return response.choices?.[0]?.message?.content ?? "";
    } catch (error) {
      // Surface provider failures as an operational (upstream) error.
      throw new AppError(`OpenAI completion request failed: ${error.message}`, 502);
    }
  }

  return { name: `openai:${model}`, complete };
}

module.exports = createOpenAIProvider;
