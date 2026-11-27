const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

const { createFixture } = require("./helpers/fixture");

let fixture;
let agentService;
let createLlmPlanner;
let prompts;
let embeddingService;
let profilesRepository;

before(async () => {
  fixture = createFixture();
  agentService = require("../src/services/agentService");
  ({ createLlmPlanner } = require("../src/agent/planners"));
  prompts = require("../src/agent/prompts");
  embeddingService = require("../src/services/embeddingService");
  profilesRepository = require("../src/repositories/profilesRepository");
  await embeddingService.indexAllJobs();
});

after(() => fixture && fixture.cleanup());

test("parses a `final` planner response", () => {
  assert.deepEqual(prompts.parsePlannerResponse('{"final":"done"}'), { final: "done" });
});

test("parses a `tool` response, tolerating prose and code fences", () => {
  const raw = 'Sure, searching now.\n```json\n{"tool":"filter_jobs","args":{"remote":true}}\n```';
  assert.deepEqual(prompts.parsePlannerResponse(raw), { tool: "filter_jobs", args: { remote: true } });
});

test("rejects unusable planner responses", () => {
  assert.throws(() => prompts.parsePlannerResponse("there is no json here"), /JSON object/);
  assert.throws(() => prompts.parsePlannerResponse('{"oops"'), /JSON/);
  assert.throws(() => prompts.parsePlannerResponse('{"hello":"world"}'), /unusable/);
  assert.throws(
    () => prompts.parsePlannerResponse('{"tool":"filter_jobs","final":"both at once"}'),
    /unusable/,
  );
});

test("the LLM planner drives the agent loop and returns its final answer", async () => {
  const replies = [
    JSON.stringify({ tool: "rank_jobs_for_profile", args: { limit: 3 } }),
    JSON.stringify({ tool: "get_job_details", args: { jobId: 1 } }),
    JSON.stringify({ final: "Job #1 is the strongest match because it shares Node.js and PostgreSQL." }),
  ];
  let call = 0;
  const fakeProvider = {
    name: "fake:llm",
    async complete() {
      const reply = replies[Math.min(call, replies.length - 1)];
      call += 1;
      return reply;
    },
  };

  const profile = profilesRepository.createProfile({
    fullName: "LLM Loop",
    email: `llm.loop.${Date.now()}@example.com`,
    skills: ["Node.js", "PostgreSQL"],
    seniority: "senior",
  });

  try {
    const result = await agentService.runJobMatchAgent({
      request: "recommend me a backend role",
      profileId: profile.id,
      planner: createLlmPlanner({ provider: fakeProvider }),
    });

    assert.equal(result.planner, "llm");
    assert.deepEqual(
      result.toolCalls.map((call2) => call2.tool),
      ["rank_jobs_for_profile", "get_job_details"],
    );
    assert.match(result.answer, /strongest match/);
    assert.equal(call, 3); // one model call per turn
    assert.ok(result.matches.length > 0);
  } finally {
    profilesRepository.deleteProfile(profile.id);
  }
});

test("the planner prompt tells the model which tools exist and what happened so far", () => {
  const text = prompts.buildPlanningPrompt({
    request: "find remote jobs",
    profile: { id: 3, fullName: "Pat", skills: ["Go"], remoteOk: true },
    tools: [
      { name: "filter_jobs", description: "Filter jobs." },
      { name: "get_profile", description: "Look up a profile." },
    ],
    scratchpad: [
      { step: 1, tool: "filter_jobs", args: { remote: true }, ok: false, error: "boom" },
      {
        step: 2,
        tool: "filter_jobs",
        args: { remote: true },
        ok: true,
        observation: { count: 1, results: [{ id: 7, title: "Go Dev", company: "Acme", score: 0.5, skills: ["Go"] }] },
      },
    ],
    step: 3,
    maxSteps: 6,
  });

  assert.match(text, /USER REQUEST: find remote jobs/);
  assert.match(text, /Active profile #3: Pat/);
  assert.match(text, /- filter_jobs: Filter jobs\./);
  assert.match(text, /ERROR boom/);
  assert.match(text, /#7 Go Dev @ Acme/);
  assert.match(text, /turn 3 of at most 6/);
});
