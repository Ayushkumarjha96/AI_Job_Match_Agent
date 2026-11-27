const config = require("../config");
const AppError = require("../utils/AppError");

/**
 * Ollama chat provider — runs a local model, so no API key and no network
 * egress are required.
 *
 * Contract: { name, complete({ system, user }) => Promise<string> }, identical
 * to the OpenAI provider, so nothing else in the app needs to know which one is
 * active.
 *
 * Uses Ollama's native `/api/chat` endpoint with `format: "json"`, which makes
 * the model return a single JSON object (the extraction service and the agent
 * planner both expect JSON and validate it with Zod afterwards).
 */
function createOllamaProvider() {
  const baseUrl = config.ollamaBaseUrl.replace(/\/+$/, "");
  const model = config.ollamaModel;
  const timeoutMs = config.ollamaTimeoutMs;

  async function complete({ system, user }) {
    let response;
    try {
      response = await fetch(`${baseUrl}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        // Abort rather than hang forever: the first call also has to load the
        // model into memory, which is why the default timeout is generous.
        signal: AbortSignal.timeout(timeoutMs),
        body: JSON.stringify({
          model,
          stream: false,
          // Force a JSON object reply.
          format: "json",
          // Reasoning models (e.g. qwen3) emit a separate "thinking" block by
          // default; disable it so the content is just the JSON we asked for.
          think: false,
          options: { temperature: 0 },
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
    } catch (error) {
      // Connection refused / DNS / timeout — the local server is unreachable.
      const reason = error.name === "TimeoutError" ? `timed out after ${timeoutMs}ms` : error.message;
      throw new AppError(
        `Could not reach Ollama at ${baseUrl} (${reason}). Is it running and is "${model}" pulled? ` +
          `Start it with "ollama serve" and pull the model with "ollama pull ${model}".`,
        503,
      );
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new AppError(
        `Ollama request failed (${response.status})${detail ? `: ${detail.slice(0, 300)}` : ""}`,
        502,
      );
    }

    const data = await response.json().catch(() => null);
    const content = data?.message?.content;
    return typeof content === "string" ? content : "";
  }

  return { name: `ollama:${model}`, complete };
}

module.exports = createOllamaProvider;
