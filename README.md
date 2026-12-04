# AI Job Match Agent

A production-style job-matching platform that turns a resume (or an existing
profile) plus a natural-language request into ranked job recommendations — and
explains *why* each job matches.

It combines **embeddings + semantic search**, **LLM-powered resume extraction**,
**hybrid (structured + vector) filtering**, a **blended match score**, and a
**tool-using AI agent** that decides which backend tools to call and in what
order before writing its answer.

> Built incrementally in phases. Every AI feature is behind a swappable provider
> abstraction: the LLM runs on **OpenRouter** in the cloud (free-tier models, no
> paid embedding API) and on **Ollama** locally, and embeddings default to a
> free offline provider. OpenAI / offline `mock` providers can be swapped in with
> one env var.

---

## Features

- **Resume → structured profile** — paste raw resume text; the LLM extracts
  skills, experience, education, location and preferences, validated with Zod.
- **Semantic job search** — jobs and profiles are embedded; cosine similarity
  ranks jobs against a free-text query or a whole profile.
- **Hybrid filtering** — structured constraints (location, remote, seniority,
  employment type, minimum salary) pre-filter the candidate set before vector
  ranking.
- **Blended match score** — `0.75 · cosine similarity + 0.25 · skill coverage`,
  plus the explicit list of shared skills used to justify each match.
- **Tool-using agent** — a bounded plan → act → observe loop with six tools and
  a deterministic fallback planner.
- **REST API** — jobs, profiles, resume extraction, semantic search, embeddings
  and the agent, all with request validation and consistent error envelopes.
- **React dashboard** — search, profiles, resume input and match results.

---

## Tech stack

| Layer | Technology |
|---|---|
| Backend | Node.js (CommonJS), Express 5 |
| Database | SQLite via the built-in `node:sqlite` (`DatabaseSync`), WAL mode |
| Validation | Zod 4 |
| Embeddings | Free offline `local` hashing provider (256-d, default) or OpenAI `text-embedding-3-small` (1536-d) |
| LLM | OpenRouter (cloud, free-tier models, default) · Ollama `qwen3.5:4b` (local) · OpenAI `gpt-4o-mini` · `mock` test double |
| Vector store | Local cosine store (swappable for pgvector / Pinecone) |
| Frontend | React 18 + Vite 6 + TypeScript + Tailwind CSS 4 |
| Tests | `node --test` (backend) · Vitest + Testing Library (frontend) |

No native database driver is required — persistence uses Node's built-in SQLite.

---

## Architecture

Layered backend (routes → controllers → services → repositories), with an
`agent/` package for orchestration. Dependencies point inward, so the agent
reuses the same services and repositories as the REST API instead of duplicating
logic.

```
                 ┌──────────────────────────────────────────────┐
   HTTP  ──────► │ routes → validate(Zod) → controllers          │
                 └──────────────────────────────────────────────┘
                                     │
                 ┌───────────────────┴──────────────────────────┐
                 │ services                                      │
                 │  · semanticSearchService  (hybrid search)     │
                 │  · resumeExtractionService(LLM → Zod)         │
                 │  · embeddingService (index/sync vectors)      │
                 │  · agentService     (plan → act → observe)    │
                 └───────────────────┬──────────────────────────┘
                     ┌───────────────┼───────────────┐
                     ▼               ▼               ▼
              repositories      embeddings/      vector/
              (SQL, camelCase)  (providers)      (cosine store)
                     │               │               │
                     └────────────► SQLite ◄─────────┘
```

**Providers are lazily constructed and selected by env var**
(`EMBEDDING_PROVIDER`, `LLM_PROVIDER`, `OPENROUTER_MODEL`, `OLLAMA_MODEL`,
`AGENT_PLANNER`). The app always starts; a misconfigured provider only surfaces
as a `503` when a feature actually needs it (missing OpenRouter key, or an
unreachable Ollama server).

### Request flow

1. **Ingest** — `POST /profiles/extract` sends resume text to the LLM, validates
   the JSON with Zod, stores the profile and embeds it.
2. **Index** — jobs/profiles are embedded and stored in the local vector store
   (keyed by model + content hash, so unchanged text is skipped).
3. **Search** — `POST /search/semantic` applies structured filters to get a
   candidate id set, then ranks those vectors by cosine similarity.
4. **Match** — the agent's `rank_jobs_for_profile` tool blends similarity with
   skill coverage and returns the shared skills behind each score.
5. **Answer** — the agent summarises the best matches and the reason each one
   fits; if the LLM planner is unavailable it degrades to the deterministic
   planner and a synthesised answer.

### The agent (Phase 5)

- **Tools** (all thin adapters over existing services/repositories):
  `search_jobs_semantically`, `rank_jobs_for_profile`, `filter_jobs`,
  `get_job_details`, `get_profile`, `update_profile`.
- **Planners**: `llm` (the model replies with a JSON action, one tool per turn)
  and `heuristic` (deterministic: rank/search → inspect the top hit → answer).
  The service **falls back automatically** from `llm` to `heuristic` when the
  model is unconfigured, rate-limited or returns an unusable action.
- **Safety**: every tool call is Zod-validated; unknown tools, invalid arguments
  and tool errors are recorded on a scratchpad and the loop continues; the step
  budget (`AGENT_MAX_STEPS`) bounds the run.

---

## Project structure

```
backend/
  server.js                 # HTTP bootstrap + process safety nets
  src/
    app.js                  # Express app factory (used by tests too)
    config/                 # env-driven configuration
    db/                     # sqlite connection, schema, seed, migrations
    embeddings/             # provider abstraction + local/openai providers
    vector/                 # cosine similarity + local vector store
    llm/                    # LLM provider abstraction + openrouter/ollama/openai/mock
    repositories/           # SQL access (snake_case DB ↔ camelCase API)
    services/               # search, extraction, embedding, agent orchestration
    agent/                  # tools, planners, prompt, ranking, summariser
    routes/ controllers/    # REST surface (jobs, profiles, search, agent…)
    middleware/ validators/ # Zod validation + error handling
  tests/                    # node --test suites (agent tools/service/planner)
data/seed/jobs.json         # ~50 realistic seed jobs
frontend/                   # React + Vite dashboard
```

---

## Getting started

**Prerequisites:** Node.js **22.5+** (developed and tested on Node 24) — older
versions lack the built-in `node:sqlite` module.

```bash
# 1. Install dependencies for the API and the dashboard
npm run install:all

# 2. Configure environment (optional — see "Environment variables")
cp .env.example .env        # Windows PowerShell: Copy-Item .env.example .env

# 3. Create the database and load the seed jobs
npm run db:seed

# 4. Embed the jobs so semantic search works
npm run embed:index
```

### Using OpenRouter (cloud, free-tier models)

Resume extraction and the agent planner use **OpenRouter** in the cloud. Create a
key at <https://openrouter.ai/keys> and put it in `.env` (or the Render
dashboard) — never commit it.

```bash
# .env
LLM_PROVIDER=openrouter
OPENROUTER_API_KEY=sk-or-...           # your key (never committed)
OPENROUTER_MODEL=meta-llama/llama-3.3-70b-instruct:free
EMBEDDING_PROVIDER=local               # embeddings stay local and free
```

Free-tier model ids end in `:free`; browse them at <https://openrouter.ai/models>.
OpenRouter speaks the OpenAI-compatible Chat Completions API, so the provider
reuses the `openai` SDK pointed at `https://openrouter.ai/api/v1`. Rate limits
(429), unavailable models (404), bad keys (401/403), no credits (402), upstream
5xx and timeouts all surface as clear, actionable API errors.

### Using a local LLM with Ollama (optional, no API key)

Prefer a model on your own machine? Switch one variable:

```bash
# 1. Install Ollama from https://ollama.com, then start the server
ollama serve

# 2. Pull the model (once)
ollama pull qwen3.5:4b
```

```bash
# Windows PowerShell
$env:LLM_PROVIDER="ollama"; $env:OLLAMA_MODEL="qwen3.5:4b"

# macOS / Linux
export LLM_PROVIDER=ollama OLLAMA_MODEL=qwen3.5:4b
```

Switch providers at any time with one variable: `openrouter` (cloud),
`ollama` (local), `openai` (cloud) or `mock` (canned test data).

### Running fully offline (no model at all)

For tests/CI you can bypass every external service (embeddings become a
deterministic local hashing vector, the LLM returns canned data):

```bash
# Windows PowerShell
$env:EMBEDDING_PROVIDER="local"; $env:LLM_PROVIDER="mock"; $env:AGENT_PLANNER="heuristic"

# macOS / Linux
export EMBEDDING_PROVIDER=local LLM_PROVIDER=mock AGENT_PLANNER=heuristic
```

### Run the backend

```bash
npm run dev      # nodemon, auto-reload  → http://localhost:5000
# or
npm start        # plain node
```

### Run the frontend

```bash
npm run dev:frontend      # Vite dev server → http://localhost:5173
```

The dev server proxies `/api/*` to `http://localhost:5000`, so start the backend
first. For a production bundle: `npm run build:frontend`.

---

## Environment variables

All variables are optional (safe defaults) except `OPENROUTER_API_KEY` when you
select the OpenRouter LLM provider. Copy `.env.example` to `.env`.

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | `production` hides 5xx details and raises the log level |
| `PORT` | `5000` | HTTP port for the API |
| `CORS_ORIGIN` | *(any)* | Comma-separated allowed browser origins (set in production) |
| `DATABASE_PATH` | `./data/app.sqlite` | SQLite file, relative to the project root |
| `EMBEDDING_PROVIDER` | `local` | `local` (offline hashing, free) or `openai` |
| `OPENAI_API_KEY` | *(empty)* | Required only by the `openai` embedding/LLM providers |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | Embedding model name |
| `EMBEDDING_DIMENSIONS` | *(model default)* | Optional output size for `text-embedding-3-*` |
| `EMBEDDING_AUTO_INDEX` | `true` | Keep vectors in sync on job/profile writes |
| `VECTOR_STORE` | `local` | Vector backend (`local` today; pgvector/Pinecone later) |
| `LLM_PROVIDER` | `ollama` | `openrouter` (cloud), `ollama` (local), `openai` (cloud) or `mock` (tests only) |
| `LLM_MODEL` | `gpt-4o-mini` | Chat model used when `LLM_PROVIDER=openai` |
| `OPENROUTER_API_KEY` | *(empty)* | OpenRouter key — required when `LLM_PROVIDER=openrouter` (never commit it) |
| `OPENROUTER_MODEL` | `meta-llama/llama-3.3-70b-instruct:free` | Model id (free-tier ids end in `:free`) |
| `OPENROUTER_BASE_URL` | `https://openrouter.ai/api/v1` | OpenRouter's OpenAI-compatible base URL |
| `OPENROUTER_TIMEOUT_MS` | `60000` | Per-request timeout |
| `OPENROUTER_REFERER` | *(empty)* | Optional attribution header (app URL) |
| `OPENROUTER_TITLE` | `AI Job Match Agent` | Optional attribution header (app name) |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Ollama server URL |
| `OLLAMA_MODEL` | `qwen3.5:4b` | Local model name (`ollama list` to see what you have) |
| `OLLAMA_TIMEOUT_MS` | `120000` | Per-request timeout (the first call also loads the model) |
| `AGENT_PLANNER` | `llm` | `llm` or `heuristic` (deterministic, offline) |
| `AGENT_MAX_STEPS` | `6` | Hard cap on agent turns |

---

## Deployment (Render + Vercel)

The backend targets **Render** and the frontend targets **Vercel**. Two manifests
are checked in:

- `render.yaml` — a Render Blueprint for the API (`runtime: node`, `plan: free`,
  health check `/api/v1/health`, `startCommand: npm run start:deploy`).
- `frontend/vercel.json` — the Vite framework preset, `npm run build`, output
  `dist`.

**Secrets never live in git.** `render.yaml` marks `OPENROUTER_API_KEY` and
`CORS_ORIGIN` as `sync: false`, so you enter them in the Render dashboard. The
app only needs one secret to run in the cloud: your OpenRouter key.

```text
# Render → your service → Environment
LLM_PROVIDER=openrouter
OPENROUTER_MODEL=meta-llama/llama-3.3-70b-instruct:free
EMBEDDING_PROVIDER=local
VECTOR_STORE=local
OPENROUTER_API_KEY=<paste in the dashboard — never commit it>
CORS_ORIGIN=https://<your-vercel-app>.vercel.app
```

`npm run start:deploy` re-seeds the jobs (idempotent — it skips when jobs exist)
and refreshes the job embeddings before starting the server, so semantic search
works after each deploy. Render's free plan has an **ephemeral filesystem**, so
the SQLite file is recreated on every deploy — existing *seed* jobs are restored
by the seed step, but profiles/match history do not persist across deploys. Attach
a persistent disk and point `DATABASE_PATH` at it if you need durable data.

> `render.yaml` **creates** a service; it does not update an existing dashboard
> service. To apply it, use "New → Blueprint" and point it at this repo, or copy
> the env vars above into your existing service.

---

## API reference

Base path: `/api/v1`. Errors use `{ "error": { "message": "...", "details": [...] } }`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Liveness probe |
| `GET` | `/jobs` | List/filter jobs (pagination + filters) |
| `POST` | `/jobs` | Create a job |
| `GET` | `/jobs/:id` | Fetch one job |
| `PATCH` | `/jobs/:id` | Update a job |
| `DELETE` | `/jobs/:id` | Delete a job |
| `GET` | `/profiles` | List profiles |
| `POST` | `/profiles` | Create a profile |
| `POST` | `/profiles/extract` | Resume text → LLM extraction → profile (embedded) |
| `GET` | `/profiles/:id` | Fetch one profile |
| `PATCH` | `/profiles/:id` | Update a profile (re-embeds) |
| `DELETE` | `/profiles/:id` | Delete a profile |
| `POST` | `/search/semantic` | Semantic search by `query` or `profileId`, optional `filters` |
| `GET` | `/embeddings/stats` | Vector counts per owner type / model |
| `POST` | `/embeddings/index` | Backfill/refresh embeddings (`target`, `force`) |
| `GET` | `/agent/tools` | Agent tool catalog with JSON schemas |
| `POST` | `/agent/run` | Run the agent for a request |

> `filters.minSalary` matches jobs whose **range top** (`salary_max`) meets the
> value — i.e. "this job can pay at least X".

---

## Example agent request

Ask the agent to match your stored profile (or pass `resumeText` instead of
`profileId`). The response includes a written answer, the ranked matches, and
every tool the agent called.

```bash
curl.exe -s -X POST http://localhost:5000/api/v1/agent/run \
  -H "Content-Type: application/json" \
  --data-binary '{
    "request": "Remote or San Francisco senior backend roles, at least $150k",
    "profileId": 1,
    "maxSteps": 6
  }'
```

Abridged response:

```json
{
  "data": {
    "answer": "Matching your profile against \"Remote or San Francisco senior backend roles, at least $150k\" turned up 5 jobs. Best matches:\n1. Senior Backend Engineer at Northwind Labs — shares 5 skills (Node.js, TypeScript, PostgreSQL, AWS, Docker), 49% match score, senior level, San Francisco, CA, USD 170,000 - USD 220,000. …",
    "matches": [
      {
        "id": 1,
        "title": "Senior Backend Engineer",
        "company": "Northwind Labs",
        "matchScore": 0.4847,
        "matchPercent": 48,
        "semanticScore": 0.3129,
        "skillCoverage": 1,
        "matchedSkills": ["Node.js", "TypeScript", "PostgreSQL", "AWS", "Docker"]
      }
    ],
    "profileId": 1,
    "toolCalls": [
      { "step": 1, "tool": "rank_jobs_for_profile", "args": { "limit": 5 }, "ok": true },
      { "step": 2, "tool": "get_job_details", "args": { "jobId": 1 }, "ok": true }
    ]
  },
  "meta": { "planner": "heuristic", "steps": 3, "toolCallCount": 2, "embeddingModel": "local:hashing-256", "durationMs": 29 }
}
```

With a real key and `AGENT_PLANNER=llm`, `meta.planner` is `"llm"` and the model
chooses the tools itself.

---

## Testing

```bash
npm test                # backend: node --test (agent tools, service, planner)
npm run test:frontend   # frontend: Vitest + Testing Library
npm run test:all        # both suites
```

Backend tests run against an isolated temporary SQLite database with the
offline `local` embedding provider and the `mock` LLM, so they need no API key
and no network.

---

## Scripts

| Command | Description |
|---|---|
| `npm run install:all` | Install backend + frontend dependencies |
| `npm run dev` | Start the API with nodemon |
| `npm start` | Start the API |
| `npm run start:deploy` | Seed + embed jobs, then start (the Render start command) |
| `npm run dev:frontend` | Start the Vite dev server |
| `npm run build:frontend` | Type-check + production build of the dashboard |
| `npm run db:seed` | Seed jobs (skips if jobs already exist) |
| `npm run db:reset` | Drop and reseed the database |
| `npm run embed:index` | Backfill/refresh embeddings (`-- --force`, `-- --target=jobs`) |
| `npm test` / `npm run test:frontend` / `npm run test:all` | Test suites |

---

## Design notes & limitations

- **Local-only vector store** — cosine search runs in-process over embeddings
  held in SQLite; fine for tens of thousands of rows, but swap in pgvector or a
  managed index for large corpora (the `vector/` layer is the isolated seam).
- **SQLite** is single-writer. Great for local/portfolio use; use a client/server
  database for heavy concurrent writes.
- **The `local` embedding provider** is a deterministic hashing bag-of-words
  model — useful offline, but genuine semantic quality requires the OpenAI
  provider.
- **Match score is a heuristic** (`0.75·similarity + 0.25·skill coverage`), not a
  learned ranking model.
- **No authentication** — profiles are keyed by id; add auth before multi-user
  deployment.
- **Agent steps are bounded** and the planner can degrade, so a run always
  terminates with either an answer or a clear error.
- **Small local models are slow and chatty.** With `qwen3.5:4b` a single
  extraction can take ~30s (the first call also loads the model) and the planner
  tends to keep calling tools instead of concluding, so the run often ends at
  the step cap with the deterministic synthesised answer. It works, but for a
  snappier, fully predictable flow set `AGENT_PLANNER=heuristic`, or raise
  `AGENT_MAX_STEPS` / use a larger model.
