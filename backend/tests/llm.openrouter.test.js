// Select the provider under test before anything reads the config.
process.env.LLM_PROVIDER = "openrouter";
process.env.OPENROUTER_API_KEY = "test-key";
process.env.OPENROUTER_MODEL = "test/model:free";
process.env.OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

const test = require("node:test");
const assert = require("node:assert/strict");

const createOpenRouterProvider = require("../src/llm/openrouterProvider");
const { getLlmProvider } = require("../src/llm");
const config = require("../src/config");
const AppError = require("../src/utils/AppError");

/**
 * The openai SDK snapshots `global.fetch` when the client is constructed, so the
 * stub must be installed BEFORE `createOpenRouterProvider()` is called.
 */
async function withFetch(stub, fn) {
  const original = global.fetch;
  global.fetch = stub;
  try {
    return await fn();
  } finally {
    global.fetch = original;
  }
}

/** A real Response, so the SDK's parsing/error paths run for real. */
function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

/** Read one header from whatever shape the SDK hands to fetch. */
function headerValue(headers, name) {
  if (!headers) return undefined;
  if (typeof headers.get === "function") return headers.get(name) ?? undefined;
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : undefined;
}

test("reports an openrouter:<model> provider name", () => {
  const provider = createOpenRouterProvider();
  assert.equal(provider.name, "openrouter:test/model:free");
  assert.equal(typeof provider.complete, "function");
});

test("calls OpenRouter's OpenAI-compatible endpoint with the right payload", async () => {
  let captured;
  const stub = async (url, init) => {
    captured = { url: String(url), headers: init.headers, body: JSON.parse(init.body) };
    return jsonResponse(200, {
      choices: [{ message: { role: "assistant", content: '{"fullName":"Ada"}' } }],
    });
  };

  const result = await withFetch(stub, () => {
    const provider = createOpenRouterProvider();
    return provider.complete({ system: "SYS", user: "USR" });
  });

  assert.equal(result, '{"fullName":"Ada"}');
  assert.equal(captured.url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(captured.body.model, "test/model:free");
  assert.equal(captured.body.temperature, 0);
  assert.equal(captured.body.messages[0].role, "system");
  assert.equal(captured.body.messages[0].content, "SYS");
  assert.equal(captured.body.messages[1].content, "USR");
  // The key travels as a bearer token, and attribution headers are attached.
  assert.match(headerValue(captured.headers, "authorization"), /^Bearer test-key$/);
  assert.equal(headerValue(captured.headers, "x-title"), "AI Job Match Agent");
});

test("returns an empty string when the model has no content", async () => {
  const stub = async () => jsonResponse(200, { choices: [{ message: { role: "assistant" } }] });

  const result = await withFetch(stub, () => {
    const provider = createOpenRouterProvider();
    return provider.complete({ system: "s", user: "u" });
  });

  assert.equal(result, "");
});

test("maps a 429 rate limit to a 429 AppError that mentions retry-after", async () => {
  const stub = async () =>
    jsonResponse(429, { error: { message: "rate limited" } }, { "retry-after": "30" });

  await withFetch(stub, async () => {
    const provider = createOpenRouterProvider();
    await assert.rejects(
      () => provider.complete({ system: "s", user: "u" }),
      (error) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 429);
        assert.match(error.message, /rate limit/i);
        assert.match(error.message, /retry after 30s/);
        return true;
      },
    );
  });
});

test("maps an unavailable model (404) to a 503 AppError", async () => {
  const stub = async () => jsonResponse(404, { error: { message: "model not found" } });

  await withFetch(stub, async () => {
    const provider = createOpenRouterProvider();
    await assert.rejects(
      () => provider.complete({ system: "s", user: "u" }),
      (error) => {
        assert.equal(error.statusCode, 503);
        assert.match(error.message, /"test\/model:free" is unavailable/);
        return true;
      },
    );
  });
});

test("maps an authentication failure (401) to a 503 AppError", async () => {
  const stub = async () => jsonResponse(401, { error: { message: "invalid key" } });

  await withFetch(stub, async () => {
    const provider = createOpenRouterProvider();
    await assert.rejects(
      () => provider.complete({ system: "s", user: "u" }),
      (error) => {
        assert.equal(error.statusCode, 503);
        assert.match(error.message, /rejected the API key/);
        return true;
      },
    );
  });
});

test("maps an out-of-credits response (402) to a 503 AppError", async () => {
  const stub = async () => jsonResponse(402, { error: { message: "insufficient credits" } });

  await withFetch(stub, async () => {
    const provider = createOpenRouterProvider();
    await assert.rejects(
      () => provider.complete({ system: "s", user: "u" }),
      (error) => {
        assert.equal(error.statusCode, 503);
        assert.match(error.message, /no remaining credits/);
        return true;
      },
    );
  });
});

test("maps an upstream server error (500) to a 502 AppError", async () => {
  const stub = async () => jsonResponse(500, { error: { message: "boom" } });

  await withFetch(stub, async () => {
    const provider = createOpenRouterProvider();
    await assert.rejects(
      () => provider.complete({ system: "s", user: "u" }),
      (error) => {
        assert.equal(error.statusCode, 502);
        assert.match(error.message, /OpenRouter is unavailable \(500\)/);
        return true;
      },
    );
  });
});

test("maps a request timeout to a 504 AppError", async () => {
  const original = config.openrouterTimeoutMs;
  config.openrouterTimeoutMs = 25; // keep the test fast

  const stub = (_url, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener?.("abort", () =>
        reject(new DOMException("The operation was aborted.", "AbortError")),
      );
    });

  try {
    await withFetch(stub, async () => {
      const provider = createOpenRouterProvider();
      await assert.rejects(
        () => provider.complete({ system: "s", user: "u" }),
        (error) => {
          assert.ok(error instanceof AppError, `expected AppError, got ${error?.constructor?.name}`);
          assert.equal(error.statusCode, 504);
          assert.match(error.message, /timed out after 25ms/);
          return true;
        },
      );
    });
  } finally {
    config.openrouterTimeoutMs = original;
  }
});

test("throws a 503 when OPENROUTER_API_KEY is missing", () => {
  const original = config.openrouterApiKey;
  config.openrouterApiKey = "";
  try {
    assert.throws(
      () => createOpenRouterProvider(),
      (error) => {
        assert.ok(error instanceof AppError);
        assert.equal(error.statusCode, 503);
        assert.match(error.message, /OPENROUTER_API_KEY is not configured/);
        return true;
      },
    );
  } finally {
    config.openrouterApiKey = original;
  }
});

test("getLlmProvider selects openrouter when LLM_PROVIDER=openrouter", () => {
  const provider = getLlmProvider();
  assert.equal(provider.name, "openrouter:test/model:free");
});
