import type { ReactNode } from "react";
import type { Profile } from "../api/types";
import { formatSalary, humanize, initials } from "../lib/format";
import Tag from "./ui/Tag";

/** Read-only, clearly-structured rendering of an extracted/stored profile. */
export default function ProfileSummary({ profile }: { profile: Profile }) {
  const salary = formatSalary(profile.desiredSalaryMin, profile.desiredSalaryMax);

  const facts: Array<{ label: string; value: string | null }> = [
    { label: "Location", value: profile.location },
    { label: "Experience", value: profile.yearsExperience != null ? `${profile.yearsExperience} yrs` : null },
    { label: "Seniority", value: profile.seniority ? humanize(profile.seniority) : null },
    { label: "Remote", value: profile.remoteOk ? "Open to remote" : "On-site preferred" },
    { label: "Target salary", value: salary },
    { label: "Email", value: profile.email },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-sm font-semibold text-indigo-700">
          {initials(profile.fullName) || "?"}
        </div>
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-slate-900">{profile.fullName}</h3>
          {profile.headline && <p className="text-sm text-slate-600">{profile.headline}</p>}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
        {facts
          .filter((fact) => fact.value)
          .map((fact) => (
            <div key={fact.label}>
              <dt className="text-xs text-slate-400">{fact.label}</dt>
              <dd className="truncate text-slate-700" title={fact.value ?? undefined}>
                {fact.value}
              </dd>
            </div>
          ))}
      </dl>

      {profile.summary && (
        <Section title="Summary">
          <p className="text-sm leading-relaxed text-slate-600">{profile.summary}</p>
        </Section>
      )}

      <Section title={`Skills (${profile.skills.length})`}>
        {profile.skills.length ? (
          <div className="flex flex-wrap gap-1.5">
            {profile.skills.map((skill) => (
              <Tag key={skill}>{skill}</Tag>
            ))}
          </div>
        ) : (
          <p className="text-sm text-slate-400">No skills extracted.</p>
        )}
      </Section>

      {profile.education.length > 0 && (
        <Section title="Education">
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
            {profile.education.map((entry) => (
              <li key={entry}>{entry}</li>
            ))}
          </ul>
        </Section>
      )}

      {profile.preferredLocations.length > 0 && (
        <Section title="Preferred locations">
          <div className="flex flex-wrap gap-1.5">
            {profile.preferredLocations.map((location) => (
              <Tag key={location} tone="accent">
                {location}
              </Tag>
            ))}
          </div>
        </Section>
      )}

      {profile.resumeText && (
        <details className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <summary className="cursor-pointer text-xs font-medium text-slate-600">
            Raw resume text
          </summary>
          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
            {profile.resumeText}
          </pre>
        </details>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
        {title}
      </h4>
      {children}
    </div>
  );
}
