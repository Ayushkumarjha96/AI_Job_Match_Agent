const OpenAI = require("openai");

const config = require("../config");
const AppError = require("../utils/AppError");

/**
 * OpenRouter chat provider (primary cloud LLM).
 *
 * OpenRouter exposes an OpenAI-compatible Chat Completions API, so the existing
 * `openai` SDK is reused with a different `baseURL` instead of adding a second
 * HTTP client. Same single-shot contract as the other providers:
 *   { name, complete({ system, user }) => Promise<string> }
 *
 * Free-tier models are available (their ids end in ":free"); point
 * OPENROUTER_MODEL at one. The API key is read from the environment only and is
 * never hard-coded, logged or echoed back to the client.
 */
function createOpenRouterProvider() {
  if (!config.openrouterApiKey) {
    throw new AppError(
      "OPENROUTER_API_KEY is not configured. Add it to your .env file (or the " +
        "Render dashboard) to run resume extraction and the agent planner.",
      503,
    );
  }

  const model = config.openrouterModel;
  const client = new OpenAI({
    apiKey: config.openrouterApiKey,
    baseURL: config.openrouterBaseUrl,
    timeout: config.openrouterTimeoutMs,
    // Retries are mapped by us so a 429 surfaces an actionable message rather
    // than an opaque SDK error after a silent retry storm.
    maxRetries: 0,
    // OpenRouter-recommended attribution headers. Not secrets.
    defaultHeaders: {
      ...(config.openrouterReferer ? { "HTTP-Referer": config.openrouterReferer } : {}),
      "X-Title": config.openrouterTitle,
    },
  });

  async function complete({ system, user }) {
    let response;
    try {
      response = await client.chat.completions.create({
        model,
        // Deterministic output. JSON mode is intentionally not requested: many
        // free-tier models reject `response_format`, and the caller already
        // tolerates prose-wrapped JSON.
        temperature: 0,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      });
    } catch (error) {
      throw toAppError(error, model);
    }

    const content = response.choices?.[0]?.message?.content;
    return typeof content === "string" ? content : "";
  }

  return { name: `openrouter:${model}`, complete };
}

/**
 * Map an SDK/HTTP failure onto a clear, actionable AppError.
 * 429 (rate limit), 404 (unavailable model), 401/403 (bad key), 402 (no credits),
 * timeouts and 5xx each get their own message and status code.
 */
function toAppError(error, model) {
  const status = error?.status ?? error?.response?.status;
  const detail = typeof error?.message === "string" ? error.message : "unknown error";
  const retryAfter = error?.headers?.get?.("retry-after") ?? error?.headers?.["retry-after"];

  // The openai SDK does not set `error.name` on its subclasses, so match on the
  // constructor name (APIConnectionTimeoutError extends APIConnectionError).
  const kind = error?.constructor?.name;
  const isTimeout =
    kind === "APIConnectionTimeoutError" ||
    error?.name === "APIConnectionTimeoutError" ||
    error?.name === "TimeoutError" ||
    error?.code === "ETIMEDOUT";

  if (isTimeout) {
    return new AppError(
      `OpenRouter timed out after ${config.openrouterTimeoutMs}ms (model "${model}").`,
      504,
    );
  }

  if (kind === "APIConnectionError" || error?.name === "APIConnectionError") {
    return new AppError(
      `Could not reach OpenRouter at ${config.openrouterBaseUrl} (${detail}).`,
      502,
    );
  }

  switch (status) {
    case 401:
    case 403:
      return new AppError(
        "OpenRouter rejected the API key. Check OPENROUTER_API_KEY (it is never hard-coded).",
        503,
      );
    case 402:
      return new AppError(
        `OpenRouter has no remaining credits for "${model}". Switch to a free-tier model (ids end in ":free").`,
        503,
      );
    case 404:
      return new AppError(
        `OpenRouter model "${model}" is unavailable. Set OPENROUTER_MODEL to a valid model id.`,
        503,
      );
    case 429:
      return new AppError(
        `OpenRouter rate limit reached for "${model}"${
          retryAfter ? `; retry after ${retryAfter}s` : ""
        }. Try again shortly or switch to another free-tier model.`,
        429,
      );
    default:
      if (typeof status === "number" && status >= 500) {
        return new AppError(`OpenRouter is unavailable (${status}). Try again shortly.`, 502);
      }
      return new AppError(
        `OpenRouter request failed${status ? ` (${status})` : ""}: ${detail}`,
        502,
      );
  }
}

module.exports = createOpenRouterProvider;
