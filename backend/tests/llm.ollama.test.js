// Select the provider under test before anything reads the config.
process.env.LLM_PROVIDER = "ollama";

const test = require("node:test");
const assert = require("node:assert/strict");

const createOllamaProvider = require("../src/llm/ollamaProvider");
const { getLlmProvider } = require("../src/llm");
const AppError = require("../src/utils/AppError");

/** Run `fn` with global.fetch replaced by `stub`, then restore it. */
async function withFetch(stub, fn) {
  const original = global.fetch;
  global.fetch = stub;
  try {
    return await fn();
  } finally {
    global.fetch = original;
  }
}

test("reports an ollama:<model> provider name", () => {
  const provider = createOllamaProvider();
  assert.match(provider.name, /^ollama:/);
  assert.equal(typeof provider.complete, "function");
});

test("posts a JSON-mode chat request and returns the message content", async () => {
  let captured;
  const stub = async (url, init) => {
    captured = { url, body: JSON.parse(init.body) };
    return {
      ok: true,
      status: 200,
      json: async () => ({ message: { role: "assistant", content: '{"fullName":"Ada"}' } }),
      text: async () => "",
    };
  };

  const provider = createOllamaProvider();
  const result = await withFetch(stub, () => provider.complete({ system: "SYS", user: "USR" }));

  assert.equal(result, '{"fullName":"Ada"}');
  assert.match(captured.url, /\/api\/chat$/);
  assert.equal(captured.body.stream, false);
  assert.equal(captured.body.format, "json");
  assert.equal(captured.body.messages[0].role, "system");
  assert.equal(captured.body.messages[0].content, "SYS");
  assert.equal(captured.body.messages[1].content, "USR");
  assert.ok(captured.body.model, "model should be sent");
});

test("maps a connection failure to a 503 AppError", async () => {
  const stub = async () => {
    throw new TypeError("fetch failed");
  };
  const provider = createOllamaProvider();

  await assert.rejects(
    () => withFetch(stub, () => provider.complete({ system: "s", user: "u" })),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.statusCode, 503);
      assert.match(error.message, /Could not reach Ollama/);
      return true;
    },
  );
});

test("maps a non-2xx response to a 502 AppError", async () => {
  const stub = async () => ({
    ok: false,
    status: 404,
    text: async () => "model not found",
  });
  const provider = createOllamaProvider();

  await assert.rejects(
    () => withFetch(stub, () => provider.complete({ system: "s", user: "u" })),
    (error) => {
      assert.equal(error.statusCode, 502);
      assert.match(error.message, /Ollama request failed \(404\)/);
      return true;
    },
  );
});

test("getLlmProvider selects ollama when LLM_PROVIDER=ollama", () => {
  const provider = getLlmProvider();
  assert.match(provider.name, /^ollama:/);
});
