import { useEffect, useState } from "react";
import { semanticSearchJobs } from "../api/search";
import type { Profile } from "../api/types";
import { useAsyncAction } from "../hooks/useAsyncAction";
import { EMPTY_FILTERS, toJobFilters } from "../lib/filters";
import type { FiltersState } from "../lib/filters";
import Button from "./ui/Button";
import Card from "./ui/Card";
import EmptyState from "./ui/EmptyState";
import { Field, inputClass } from "./ui/Field";
import FilterControls from "./FilterControls";
import JobResults from "./JobResults";
import type { ResultJob } from "./JobResults";

const MIN_SCORE_OPTIONS = [
  { value: "", label: "Any score" },
  { value: "0.2", label: "≥ 20%" },
  { value: "0.35", label: "≥ 35%" },
  { value: "0.5", label: "≥ 50%" },
  { value: "0.65", label: "≥ 65%" },
];

interface MatchesTabProps {
  activeProfile: Profile | null;
  onGoToProfile: () => void;
}

/**
 * Ranks every job against the active profile via POST /search/semantic
 * (`profileId` mode) and shows each job's similarity score and shared skills.
 */
export default function MatchesTab({ activeProfile, onGoToProfile }: MatchesTabProps) {
  const [filters, setFilters] = useState<FiltersState>(EMPTY_FILTERS);
  const [minScore, setMinScore] = useState("0.2");
  const [jobs, setJobs] = useState<ResultJob[]>([]);

  const search = useAsyncAction(semanticSearchJobs);
  const profileId = activeProfile?.id ?? null;

  async function runMatches() {
    if (profileId == null) return;
    const result = await search.run({
      profileId,
      limit: 24,
      minScore: minScore ? Number(minScore) : undefined,
      filters: toJobFilters(filters),
    });
    if (result.ok) setJobs(result.data.data);
  }

  // Re-rank whenever the active profile changes.
  useEffect(() => {
    if (profileId == null) {
      setJobs([]);
      return;
    }
    setJobs([]);
    void runMatches();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId]);

  if (!activeProfile) {
    return (
      <EmptyState
        title="No active profile"
        description="Import or create a profile first, then come back to see jobs ranked against it."
        action={<Button onClick={onGoToProfile}>Go to Resume &amp; Profile</Button>}
      />
    );
  }

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Matches for {activeProfile.fullName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {activeProfile.headline || "Ranked by cosine similarity to your profile embedding."}
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={runMatches} loading={search.loading}>
            Refresh matches
          </Button>
        </div>

        <div className="space-y-4">
          <FilterControls value={filters} onChange={setFilters} />
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-40">
              <Field label="Minimum similarity">
                <select
                  className={inputClass}
                  value={minScore}
                  onChange={(event) => setMinScore(event.target.value)}
                >
                  {MIN_SCORE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Button type="button" onClick={runMatches} loading={search.loading}>
              Apply filters
            </Button>
          </div>
        </div>
      </Card>

      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Ranked jobs
            {jobs.length > 0 && <span className="ml-2 font-normal text-slate-400">{jobs.length}</span>}
          </h2>
          <span className="text-xs text-slate-500">
            ✓ marks a skill your profile also lists
          </span>
        </div>

        <JobResults
          jobs={jobs}
          loading={search.loading}
          error={search.error}
          onRetry={runMatches}
          profileSkills={activeProfile.skills.length ? activeProfile.skills : undefined}
          showScore
          emptyTitle="No matches above the threshold"
          emptyDescription="Lower the minimum similarity or clear the filters to see more jobs."
        />
      </section>
    </div>
  );
}
