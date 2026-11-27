const crypto = require("crypto");

/**
 * Turn a job (API shape / camelCase) into the single string that gets embedded.
 * Ordering is stable so the same job always produces the same text/hash.
 */
function buildJobText(job) {
  const skills = (job.skills || []).join(", ");
  const remote = job.remote ? "remote" : job.location || "location unspecified";

  return [
    `${job.title} at ${job.company}.`,
    job.description,
    skills ? `Skills: ${skills}.` : "",
    `Location: ${remote}.`,
    job.seniority ? `Seniority: ${job.seniority}.` : "",
    job.employmentType ? `Employment type: ${job.employmentType}.` : "",
  ]
    .filter(Boolean)
    .join(" ")
    .trim();
}

/** Turn a profile into the string that gets embedded (same model as jobs). */
function buildProfileText(profile) {
  const skills = (profile.skills || []).join(", ");
  const locations = (profile.preferredLocations || []).join(", ");

  return [
    profile.headline || "",
    profile.summary || "",
    skills ? `Skills: ${skills}.` : "",
    profile.yearsExperience != null ? `${profile.yearsExperience} years of experience.` : "",
    profile.seniority ? `Seniority: ${profile.seniority}.` : "",
    locations ? `Preferred locations: ${locations}.` : "",
    profile.remoteOk ? "Open to remote work." : "",
    profile.resumeText || "",
  ]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Stable hash of (text + model). Used to skip re-embedding unchanged content:
 * if the stored hash matches, the vector is still valid.
 */
function hashContent(text, model) {
  return crypto.createHash("sha256").update(`${model}::${text}`).digest("hex");
}

module.exports = { buildJobText, buildProfileText, hashContent };
