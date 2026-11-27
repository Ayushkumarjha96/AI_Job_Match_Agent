const AppError = require("../utils/AppError");

/**
 * Deterministic LLM test double. NOT a model — it returns canned JSON so the
 * extraction pipeline (parse -> Zod validate -> store -> embed) can be tested
 * without an API key or network access.
 *
 * The behaviour is selected per call from LLM_MOCK_MODE, which lets a single
 * test process exercise every branch:
 *   valid          -> a complete, schema-valid profile
 *   incomplete     -> only a name + one skill (everything else absent)
 *   no-name        -> a sparse profile with no name (exercises the 422 path)
 *   invalid-json   -> prose, not JSON                (exercises the 422 path)
 *   invalid-schema -> JSON with wrong types          (exercises the 422 path)
 *   error          -> throws, as a failing provider would (exercises the 502 path)
 *
 * Values are intentionally marked as test data so they are never mistaken for
 * real extraction results.
 */
const VALID_PROFILE = {
  fullName: "Test Candidate",
  email: "test.candidate@example.com",
  headline: "Senior Backend Engineer",
  summary: "Backend engineer with 7 years of experience building REST APIs and distributed services.",
  skills: ["Node.js", "TypeScript", "PostgreSQL", "Docker", "AWS"],
  yearsExperience: 7,
  seniority: "senior",
  location: "Berlin, Germany",
  education: ["B.Sc. Computer Science, TU Berlin, 2016"],
  preferredLocations: ["Berlin", "Remote"],
  remoteOk: true,
  desiredSalaryMin: 90000,
  desiredSalaryMax: 120000,
};

const INCOMPLETE_PROFILE = {
  fullName: "Test Candidate",
  skills: ["Excel"],
};

function createMockProvider() {
  return {
    name: "mock:extractor",
    async complete() {
      const mode = process.env.LLM_MOCK_MODE || "valid";

      switch (mode) {
        case "valid":
          return JSON.stringify(VALID_PROFILE);
        case "incomplete":
          return JSON.stringify(INCOMPLETE_PROFILE);
        case "no-name":
          return JSON.stringify({ skills: ["Excel"], location: "Unknown" });
        case "invalid-json":
          return "I'm sorry, I could not process that resume.";
        case "invalid-schema":
          return JSON.stringify({
            skills: "react, node", // should be an array
            seniority: "boss", // not a valid seniority
            education: "BSc Computer Science", // should be an array
            yearsExperience: "many", // not a number
          });
        case "error":
          throw new AppError("Mock LLM provider failed", 502);
        default:
          throw new AppError(`Unknown LLM_MOCK_MODE: ${mode}`, 500);
      }
    },
  };
}

module.exports = createMockProvider;
