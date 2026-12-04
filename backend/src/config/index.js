const path = require("path");

// Load .env from the project root regardless of the current working directory.
require("dotenv").config({
  path: path.resolve(__dirname, "../../../.env"),
});

const config = {
  env: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT) || 5000,
  databasePath: process.env.DATABASE_PATH || "./data/app.sqlite",
  // Comma-separated list of allowed browser origins. Undefined => allow any
  // origin (permissive; fine for local development). Set CORS_ORIGIN in
  // production to restrict the API to your deployed frontend.
  corsOrigin: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    : undefined,

  // --- Embeddings (Phase 2) -------------------------------------------------
  // Embeddings default to the local provider, so no API key and no paid API is
  // required. The OpenAI key is read only from env, and only when opted in.
  openaiApiKey: process.env.OPENAI_API_KEY || "",
  embeddingModel: process.env.EMBEDDING_MODEL || "text-embedding-3-small",
  // Optional output size (text-embedding-3-* only). Empty => model default (1536).
  embeddingDimensions: Number(process.env.EMBEDDING_DIMENSIONS) || undefined,
  // "local" (default; offline, free, no key) or "openai" (requires OPENAI_API_KEY).
  embeddingProvider: process.env.EMBEDDING_PROVIDER || "local",
  // "local" today; a pgvector/Pinecone store can be swapped in later.
  vectorStore: process.env.VECTOR_STORE || "local",
  // Keep vectors in sync on job/profile writes (best effort, non-blocking).
  embeddingAutoIndex: process.env.EMBEDDING_AUTO_INDEX !== "false",

  // --- LLM (Phase 3) --------------------------------------------------------
  // Used for resume/profile extraction and the agent planner.
  // "openrouter" (cloud, free-tier models), "ollama" (local, no key),
  // "openai" (cloud) or "mock" (tests only).
  llmProvider: process.env.LLM_PROVIDER || "ollama",
  llmModel: process.env.LLM_MODEL || "gpt-4o-mini",

  // --- OpenRouter (primary cloud LLM; OpenAI-compatible API) ----------------
  // Free-tier models are available: their ids end in ":free". The key is read
  // from the environment only and must never be committed.
  openrouterApiKey: process.env.OPENROUTER_API_KEY || "",
  openrouterModel: process.env.OPENROUTER_MODEL || "meta-llama/llama-3.3-70b-instruct:free",
  openrouterBaseUrl: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
  openrouterTimeoutMs: Number(process.env.OPENROUTER_TIMEOUT_MS) || 60000,
  // Optional attribution headers OpenRouter recommends (not secrets).
  openrouterReferer: process.env.OPENROUTER_REFERER || "",
  openrouterTitle: process.env.OPENROUTER_TITLE || "AI Job Match Agent",

  // --- Ollama (local LLM) ---------------------------------------------------
  // Base URL of a running Ollama server and the model to use. Nothing here
  // requires an API key — the model runs on your machine.
  ollamaBaseUrl: process.env.OLLAMA_BASE_URL || "http://localhost:11434",
  ollamaModel: process.env.OLLAMA_MODEL || "qwen3.5:4b",
  // Generous by default: the first request also loads the model into memory.
  ollamaTimeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS) || 120000,

  // --- Agent (Phase 5) ------------------------------------------------------
  // Which brain drives the tool-calling loop: "llm" (default) or "heuristic"
  // (deterministic, offline). "heuristic" is also the automatic fallback.
  agentPlanner: process.env.AGENT_PLANNER || "llm",
  // Hard cap on agent turns so a looping model can never run unbounded.
  agentMaxSteps: Number(process.env.AGENT_MAX_STEPS) || 6,
};

module.exports = config;
