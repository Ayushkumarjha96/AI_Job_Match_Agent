/**
 * Match scoring for the agent's ranking tool.
 *
 * A vector similarity score answers "is this job textually similar to the
 * candidate?" but says nothing about explicit skill overlap — which is what a
 * recruiter (and the user) actually reads. This module blends the two so the
 * agent can explain *why* a job matches, not only how similar it is.
 */
const SEMANTIC_WEIGHT = 0.75;
const SKILL_WEIGHT = 0.25;

function normalizeSkill(value) {
  return String(value ?? "").trim().toLowerCase();
}

/** Skills listed by the job that the profile also lists (case-insensitive, deduped). */
function matchedSkills(profileSkills = [], jobSkills = []) {
  const wanted = new Set(profileSkills.map(normalizeSkill).filter(Boolean));
  const seen = new Set();
  const matches = [];

  for (const skill of jobSkills) {
    const key = normalizeSkill(skill);
    if (key && wanted.has(key) && !seen.has(key)) {
      seen.add(key);
      matches.push(skill);
    }
  }

  return matches;
}

/** Fraction of the profile's skills that the job also asks for (0..1). */
function skillCoverage(profileSkills = [], jobSkills = []) {
  const wanted = new Set(profileSkills.map(normalizeSkill).filter(Boolean));
  if (wanted.size === 0) return 0;
  return matchedSkills(profileSkills, jobSkills).length / wanted.size;
}

const round = (value, places) => Number(Number(value || 0).toFixed(places));

/**
 * Score one job against a profile.
 * `job.score` is the raw cosine similarity produced by the vector search.
 */
function scoreJobMatch(profile, job) {
  const semanticScore = Number(job?.score ?? 0);
  const coverage = skillCoverage(profile?.skills, job?.skills);
  const matchScore = SEMANTIC_WEIGHT * semanticScore + SKILL_WEIGHT * coverage;

  return {
    semanticScore: round(semanticScore, 4),
    skillCoverage: round(coverage, 3),
    matchScore: round(matchScore, 4),
    matchPercent: Math.round(matchScore * 100),
    matchedSkills: matchedSkills(profile?.skills, job?.skills),
  };
}

/** Attach the scoring breakdown to semantic results and re-rank by the blended score. */
function annotateMatches(profile, jobs = []) {
  return jobs
    .map((job) => ({ ...job, ...scoreJobMatch(profile, job) }))
    .sort((a, b) => b.matchScore - a.matchScore);
}

module.exports = { matchedSkills, skillCoverage, scoreJobMatch, annotateMatches, SEMANTIC_WEIGHT, SKILL_WEIGHT };
