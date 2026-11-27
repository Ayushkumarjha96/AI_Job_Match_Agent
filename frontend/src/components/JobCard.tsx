import type { Job } from "../api/types";
import { formatDate, formatSalary, humanize } from "../lib/format";
import { matchedSkills, matchPercent } from "../lib/match";
import ScoreBar from "./ui/ScoreBar";
import Tag from "./ui/Tag";

interface JobCardProps {
  job: Job;
  /** Present only for semantic-search results. */
  score?: number;
  /** Candidate skills to highlight against this job's skills. */
  profileSkills?: string[];
}

export default function JobCard({ job, score, profileSkills }: JobCardProps) {
  const salary = formatSalary(job.salaryMin, job.salaryMax, job.salaryCurrency);
  const posted = formatDate(job.postedAt);
  const matched = profileSkills ? matchedSkills(profileSkills, job.skills) : [];
  const matchedSet = new Set(matched.map((skill) => skill.toLowerCase()));

  return (
    <article className="flex h-full flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-sm font-semibold text-slate-900" title={job.title}>
            {job.title}
          </h3>
          <p className="truncate text-xs text-slate-500">{job.company}</p>
        </div>
        {job.remote && <Tag tone="accent">Remote</Tag>}
      </div>

      {score !== undefined && (
        <div className="mt-3">
          <ScoreBar percent={matchPercent(score)} />
        </div>
      )}

      <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
        <div className="flex items-center gap-1">
          <dt className="sr-only">Location</dt>
          <dd>{job.remote ? "Remote-friendly" : job.location ?? "Location not set"}</dd>
        </div>
        {salary && (
          <div className="flex items-center gap-1">
            <dt className="sr-only">Salary</dt>
            <dd>{salary}</dd>
          </div>
        )}
        {job.seniority && (
          <div className="flex items-center gap-1">
            <dt className="sr-only">Seniority</dt>
            <dd>{humanize(job.seniority)}</dd>
          </div>
        )}
        {job.employmentType && (
          <div className="flex items-center gap-1">
            <dt className="sr-only">Employment type</dt>
            <dd>{humanize(job.employmentType)}</dd>
          </div>
        )}
      </dl>

      <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-slate-600">{job.description}</p>

      {job.skills.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {job.skills.map((skill) => (
            <Tag key={skill} tone={matchedSet.has(skill.toLowerCase()) ? "match" : "default"}>
              {matchedSet.has(skill.toLowerCase()) ? `✓ ${skill}` : skill}
            </Tag>
          ))}
        </div>
      )}

      <div className="mt-auto flex items-center justify-between pt-3 text-[11px] text-slate-400">
        <span>{posted ? `Posted ${posted}` : `Source: ${job.source}`}</span>
        {profileSkills && job.skills.length > 0 && (
          <span>
            {matched.length}/{job.skills.length} skills matched
          </span>
        )}
      </div>
    </article>
  );
}
