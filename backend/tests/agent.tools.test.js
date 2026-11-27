const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");

const { createFixture } = require("./helpers/fixture");

// Set up the isolated DB + offline embeddings BEFORE requiring app modules.
let fixture;
let tools;
let embeddingService;
let profilesRepository;

before(async () => {
  fixture = createFixture();
  tools = require("../src/agent/tools");
  embeddingService = require("../src/services/embeddingService");
  profilesRepository = require("../src/repositories/profilesRepository");
  await embeddingService.indexAllJobs(); // make semantic search usable offline
});

after(() => fixture && fixture.cleanup());

/** Validate + run a tool the same way the agent loop does. */
async function callTool(name, args, context = {}) {
  const tool = tools.getTool(name);
  assert.ok(tool, `tool ${name} should exist`);

  const validated = tools.validateArgs(tool, args);
  assert.ok(validated.ok, `arguments should validate: ${JSON.stringify(validated.issues)}`);

  return tool.run(validated.args, context);
}

function uniqueEmail(prefix) {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 10000)}@example.com`;
}

test("exposes exactly the six documented tools with descriptions", () => {
  const list = tools.listTools();

  assert.deepEqual(
    list.map((tool) => tool.name).sort(),
    [
      "filter_jobs",
      "get_job_details",
      "get_profile",
      "rank_jobs_for_profile",
      "search_jobs_semantically",
      "update_profile",
    ],
  );

  for (const tool of list) {
    assert.equal(typeof tool.description, "string");
    assert.ok(tool.description.length > 30, `${tool.name} needs a useful description`);
    assert.equal(typeof tool.parameters, "object");
  }
});

test("rejects invalid arguments with issues instead of throwing", () => {
  const result = tools.validateArgs(tools.getTool("get_job_details"), { jobId: "not-a-number" });

  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.field === "jobId"));
});

test("coerces loose LLM-style argument types", () => {
  const result = tools.validateArgs(tools.getTool("filter_jobs"), {
    remote: "true",
    minSalary: "150000",
    limit: "3",
  });

  assert.equal(result.ok, true);
  assert.equal(result.args.remote, true);
  assert.equal(result.args.minSalary, 150000);
  assert.equal(result.args.limit, 3);
});

test("get_job_details returns a job and 404s for a missing id", async () => {
  const { job } = await callTool("get_job_details", { jobId: 1 });

  assert.equal(job.id, 1);
  assert.equal(typeof job.title, "string");
  assert.ok(Array.isArray(job.skills));

  await assert.rejects(() => callTool("get_job_details", { jobId: 999999 }), /not found/);
});

test("filter_jobs honours remote / seniority / salary constraints", async () => {
  const remote = await callTool("filter_jobs", { remote: true, limit: 5 });
  assert.ok(remote.count > 0);
  assert.ok(remote.count <= 5);
  assert.ok(remote.results.every((job) => job.remote === true));

  const senior = await callTool("filter_jobs", { seniority: "senior", limit: 100 });
  assert.ok(senior.results.length > 0);
  assert.ok(senior.results.every((job) => job.seniority === "senior"));

  const wellPaid = await callTool("filter_jobs", { minSalary: 180000, limit: 100 });
  assert.ok(wellPaid.results.every((job) => job.salaryMax == null || job.salaryMax >= 180000));
});

test("search_jobs_semantically returns similarity-ranked jobs", async () => {
  const result = await callTool("search_jobs_semantically", {
    query: "senior backend engineer node.js typescript postgresql",
    limit: 5,
  });

  assert.equal(result.mode, "query");
  assert.ok(result.count > 0);
  assert.ok(result.count <= 5);

  const scores = result.results.map((job) => job.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
  assert.ok(result.results.every((job) => Array.isArray(job.skills)));
});

test("rank_jobs_for_profile blends skill overlap into the ranking", async () => {
  const profile = profilesRepository.createProfile({
    fullName: "Test Ranker",
    email: uniqueEmail("ranker"),
    headline: "Senior Backend Engineer",
    skills: ["Node.js", "TypeScript", "PostgreSQL", "AWS", "Docker"],
    yearsExperience: 7,
    seniority: "senior",
    location: "San Francisco",
    remoteOk: true,
  });

  try {
    const result = await callTool("rank_jobs_for_profile", { profileId: profile.id, limit: 5 });

    assert.equal(result.profileId, profile.id);
    assert.ok(result.count > 0);

    const scores = result.results.map((job) => job.matchScore);
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
    assert.ok(result.results.every((job) => typeof job.matchPercent === "number"));

    const overlapping = result.results.find((job) => job.matchedSkills.length > 0);
    assert.ok(overlapping, "at least one job should share a skill with the profile");
    assert.ok(overlapping.matchedSkills.every((skill) => profile.skills.includes(skill)));
  } finally {
    profilesRepository.deleteProfile(profile.id);
  }
});

test("update_profile applies a patch and reports the changed fields", async () => {
  const profile = profilesRepository.createProfile({
    fullName: "Patch Target",
    email: uniqueEmail("patch"),
    skills: ["Java"],
  });

  try {
    const result = await callTool("update_profile", {
      profileId: profile.id,
      patch: { location: "Berlin", remoteOk: false, skills: ["Java", "Kotlin"] },
    });

    assert.deepEqual(result.updatedFields.sort(), ["location", "remoteOk", "skills"]);
    assert.equal(result.profile.location, "Berlin");
    assert.equal(result.profile.remoteOk, false);
    assert.deepEqual(result.profile.skills, ["Java", "Kotlin"]);
  } finally {
    profilesRepository.deleteProfile(profile.id);
  }
});

test("update_profile refuses an empty patch", () => {
  const result = tools.validateArgs(tools.getTool("update_profile"), { profileId: 1, patch: {} });

  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.field === "patch"));
});

test("get_profile falls back to the request's active profile", async () => {
  const profile = profilesRepository.createProfile({
    fullName: "Context Person",
    email: uniqueEmail("context"),
  });

  try {
    const result = await callTool("get_profile", {}, { profileId: profile.id });
    assert.equal(result.profile.id, profile.id);

    await assert.rejects(() => callTool("get_profile", {}, { profileId: null }), /No profileId/);
  } finally {
    profilesRepository.deleteProfile(profile.id);
  }
});
