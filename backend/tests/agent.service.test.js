const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

const { createFixture } = require("./helpers/fixture");

let fixture;
let agentService;
let createHeuristicPlanner;
let embeddingService;
let profilesRepository;

let profile;

before(async () => {
  fixture = createFixture();
  agentService = require("../src/services/agentService");
  ({ createHeuristicPlanner } = require("../src/agent/planners"));
  embeddingService = require("../src/services/embeddingService");
  profilesRepository = require("../src/repositories/profilesRepository");

  await embeddingService.indexAllJobs();

  profile = profilesRepository.createProfile({
    fullName: "Ada Applicant",
    email: `ada.${Date.now()}@example.com`,
    headline: "Senior Backend Engineer",
    skills: ["Node.js", "TypeScript", "PostgreSQL", "Docker", "AWS"],
    yearsExperience: 8,
    seniority: "senior",
    location: "San Francisco",
    remoteOk: true,
  });
});

after(() => fixture && fixture.cleanup());

/** A planner that replays a fixed script, repeating the last action forever. */
function scriptedPlanner(script, name = "scripted") {
  let index = 0;
  return {
    name,
    async next() {
      const action = script[Math.min(index, script.length - 1)];
      index += 1;
      return action;
    },
  };
}

test("runs end-to-end with the deterministic planner", async () => {
  const result = await agentService.runJobMatchAgent({
    request: "Find me senior backend engineering jobs",
    profileId: profile.id,
    planner: createHeuristicPlanner(),
  });

  assert.equal(result.planner, "heuristic");
  assert.equal(result.profileId, profile.id);
  assert.equal(result.profileCreated, false);
  assert.ok(result.matches.length > 0, "should return matches");
  assert.ok(result.answer.length > 40);
  assert.match(result.answer, /match/i);

  // The advertised plan: rank, then enrich the top hit.
  assert.deepEqual(
    result.toolCalls.map((call) => call.tool),
    ["rank_jobs_for_profile", "get_job_details"],
  );
  assert.ok(result.toolCalls.every((call) => call.ok));
  assert.equal(result.matches[0].matchedSkills.length > 0, true);
});

test("follows the planner's tool choices in order", async () => {
  const planner = scriptedPlanner([
    { type: "tool", tool: "filter_jobs", args: { remote: true, limit: 3 } },
    { type: "final", answer: "Here are three remote roles." },
  ]);

  const result = await agentService.runJobMatchAgent({ request: "remote roles only", planner });

  assert.equal(result.planner, "scripted");
  assert.equal(result.answer, "Here are three remote roles.");
  assert.deepEqual(result.toolCalls.map((call) => call.tool), ["filter_jobs"]);
  assert.equal(result.matches.length, 3);
  assert.ok(result.matches.every((job) => job.remote === true));
});

test("stops at maxSteps and still returns a synthesized answer", async () => {
  const planner = scriptedPlanner([{ type: "tool", tool: "filter_jobs", args: { limit: 2 } }], "looper");

  const result = await agentService.runJobMatchAgent({ request: "anything", maxSteps: 3, planner });

  assert.equal(result.steps, 3);
  assert.equal(result.toolCalls.length, 3);
  assert.ok(result.answer.length > 20);
  assert.ok(result.matches.length > 0);
});

test("records a failing tool and keeps going", async () => {
  const planner = scriptedPlanner([
    { type: "tool", tool: "get_job_details", args: { jobId: 999999 } },
    { type: "tool", tool: "filter_jobs", args: { limit: 2 } },
    { type: "final" },
  ]);

  const result = await agentService.runJobMatchAgent({ request: "anything", planner });

  assert.equal(result.toolCalls[0].ok, false);
  assert.match(result.toolCalls[0].error, /not found/);
  assert.equal(result.toolCalls[1].ok, true);
  assert.equal(result.matches.length, 2);
});

test("reports unknown tools and invalid arguments without crashing", async () => {
  const planner = scriptedPlanner([
    { type: "tool", tool: "delete_everything", args: {} },
    { type: "tool", tool: "get_job_details", args: { jobId: "abc" } },
    { type: "tool", tool: "filter_jobs", args: { limit: 1 } },
    { type: "final" },
  ]);

  const result = await agentService.runJobMatchAgent({ request: "anything", planner });

  assert.equal(result.toolCalls[0].ok, false);
  assert.match(result.toolCalls[0].error, /Unknown tool/);
  assert.equal(result.toolCalls[1].ok, false);
  assert.match(result.toolCalls[1].error, /Invalid tool arguments/);
  assert.equal(result.toolCalls[2].ok, true);
});

test("falls back to the heuristic planner when the LLM planner throws", async () => {
  const brokenPlanner = {
    name: "llm",
    async next() {
      throw new Error("upstream 502");
    },
  };

  const result = await agentService.runJobMatchAgent({
    request: "backend jobs",
    profileId: profile.id,
    planner: brokenPlanner,
  });

  assert.equal(result.planner, "heuristic");
  assert.ok(result.matches.length > 0);
  assert.ok(result.answer.length > 40);
});

test("falls back when the configured model returns an unusable action", async () => {
  // No planner injected: the mock LLM answers with a profile JSON, which is not
  // a valid planner action, so the agent must degrade to the heuristic planner.
  const result = await agentService.runJobMatchAgent({
    request: "backend jobs",
    profileId: profile.id,
  });

  assert.equal(result.planner, "heuristic");
  assert.ok(result.matches.length > 0);
});

test("extracts a profile from raw resume text and matches against it", async () => {
  const resumeText =
    "Jane Doe. Senior backend engineer with nine years of experience building distributed systems. " +
    "Skills: Node.js, TypeScript, PostgreSQL, AWS, Docker. Based in Berlin and open to remote work. " +
    "Previously led a platform team of six engineers.";

  const result = await agentService.runJobMatchAgent({
    request: "match me to backend roles",
    resumeText,
    planner: createHeuristicPlanner(),
  });

  assert.equal(result.profileCreated, true);
  assert.ok(result.profileId);
  assert.ok(result.extraction, "extraction metadata should be reported");

  const created = profilesRepository.getProfileById(result.profileId);
  assert.equal(created.fullName, "Test Candidate"); // deterministic mock provider
  assert.equal(created.resumeText, resumeText);
  assert.ok(result.matches.length > 0);

  profilesRepository.deleteProfile(result.profileId);
});

test("answers gracefully when there is nothing to match", async () => {
  const result = await agentService.runJobMatchAgent({
    request: "role that cannot exist zzzqqq",
    planner: scriptedPlanner([{ type: "final" }]),
  });

  assert.equal(result.profileId, null);
  assert.equal(result.matches.length, 0);
  assert.ok(result.answer.length > 20);
});

test("requires a request string", async () => {
  await assert.rejects(() => agentService.runJobMatchAgent({}), /request/);
});

test("rejects an unknown profile id", async () => {
  await assert.rejects(
    () => agentService.runJobMatchAgent({ request: "jobs", profileId: 987654 }),
    /not found/,
  );
});
