/**
 * Turns the agent's scratchpad into a human-readable final answer.
 *
 * Used when the LLM planner does not produce its own prose (the heuristic
 * planner, or a fallback), so the endpoint never returns an empty answer.
 */

// Preferred sources of "the match list", most specific first.
const RESULT_TOOLS = ["rank_jobs_for_profile", "search_jobs_semantically", "filter_jobs"];

/** Best available result set from the scratchpad, de-duplicated by job id. */
function collectMatches(scratchpad = []) {
  for (const tool of RESULT_TOOLS) {
    const entry = [...scratchpad]
      .reverse()
      .find(
        (item) =>
          item.ok &&
          item.tool === tool &&
          Array.isArray(item.observation?.results) &&
          item.observation.results.length > 0,
      );

    if (entry) {
      const seen = new Set();
      return entry.observation.results.filter((job) => {
        if (seen.has(job.id)) return false;
        seen.add(job.id);
        return true;
      });
    }
  }
  return [];
}

function formatSalary(job) {
  if (job.salaryMin == null && job.salaryMax == null) return null;
  const currency = job.salaryCurrency ?? "USD";
  const format = (amount) =>
    typeof amount === "number" ? `${currency} ${amount.toLocaleString("en-US")}` : null;

  const min = format(job.salaryMin);
  const max = format(job.salaryMax);
  if (min && max) return `${min} - ${max}`;
  return min ?? max;
}

/** "why this matches" fragments, in the order a reader cares about them. */
function reasonsFor(job) {
  const reasons = [];

  if (job.matchedSkills?.length) {
    const count = job.matchedSkills.length;
    reasons.push(`shares ${count} skill${count === 1 ? "" : "s"} (${job.matchedSkills.slice(0, 5).join(", ")})`);
  }
  if (job.matchPercent != null) reasons.push(`${job.matchPercent}% match score`);
  else if (typeof job.score === "number") reasons.push(`${Math.round(job.score * 100)}% similarity`);
  if (job.seniority) reasons.push(`${job.seniority} level`);
  if (job.remote) reasons.push("remote");
  else if (job.location) reasons.push(job.location);

  const salary = formatSalary(job);
  if (salary) reasons.push(salary);

  return reasons;
}

function synthesizeAnswer({ request, profile, matches, scratchpad = [] }) {
  const failures = scratchpad.filter((entry) => !entry.ok);

  if (!matches.length) {
    if (failures.length) {
      const first = failures[0];
      return `I couldn't complete the search for "${request}" — the ${first.tool ?? "tool"} step failed: ${first.error}.`;
    }
    return (
      `I couldn't find any jobs matching "${request}"${profile ? ` for ${profile.fullName}` : ""}. ` +
      "Try widening the filters (location, salary, remote) or run the embedding index so jobs become searchable."
    );
  }

  const subject = profile ? `${profile.fullName}'s profile` : "your request";
  const lines = [
    `Matching ${subject} against "${request}" turned up ${matches.length} job${matches.length === 1 ? "" : "s"}. Best matches:`,
  ];

  matches.slice(0, 5).forEach((job, index) => {
    const reasons = reasonsFor(job);
    lines.push(`${index + 1}. ${job.title} at ${job.company} — ${reasons.join(", ") || "close overall fit"}.`);
  });

  if (matches.length > 5) lines.push(`(+${matches.length - 5} more matching job${matches.length - 5 === 1 ? "" : "s"}.)`);

  if (profile) {
    const skills = (profile.skills ?? []).slice(0, 8).join(", ");
    lines.push(
      `Ranked against ${profile.fullName}${profile.headline ? ` (${profile.headline})` : ""}` +
        `${skills ? ` using skills: ${skills}` : ""}.`,
    );
  }

  return lines.join("\n");
}

module.exports = { collectMatches, synthesizeAnswer, RESULT_TOOLS };
