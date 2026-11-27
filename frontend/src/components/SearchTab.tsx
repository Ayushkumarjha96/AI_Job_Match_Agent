import { useEffect, useState } from "react";
import { listJobs } from "../api/jobs";
import { semanticSearchJobs } from "../api/search";
import { useAsyncAction } from "../hooks/useAsyncAction";
import { EMPTY_FILTERS, toJobFilters } from "../lib/filters";
import type { FiltersState } from "../lib/filters";
import Button from "./ui/Button";
import Card from "./ui/Card";
import { Field, inputClass } from "./ui/Field";
import FilterControls from "./FilterControls";
import JobResults from "./JobResults";
import type { ResultJob } from "./JobResults";

type Mode = "browse" | "semantic";

const MIN_SCORE_OPTIONS = [
  { value: "", label: "Any score" },
  { value: "0.2", label: "≥ 20%" },
  { value: "0.35", label: "≥ 35%" },
  { value: "0.5", label: "≥ 50%" },
  { value: "0.65", label: "≥ 65%" },
];

/**
 * Browse all jobs (keyword + structured filters) or run a semantic search
 * (free-text query embedded and ranked by cosine similarity).
 */
export default function SearchTab({ profileSkills }: { profileSkills?: string[] }) {
  const [mode, setMode] = useState<Mode>("browse");
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<FiltersState>(EMPTY_FILTERS);
  const [minScore, setMinScore] = useState("");
  const [jobs, setJobs] = useState<ResultJob[]>([]);
  const [summary, setSummary] = useState<string | null>(null);

  const semantic = useAsyncAction(semanticSearchJobs);
  const browse = useAsyncAction(listJobs);

  const isSemantic = mode === "semantic";
  const loading = isSemantic ? semantic.loading : browse.loading;
  const error = isSemantic ? semantic.error : browse.error;

  async function runBrowse() {
    const result = await browse.run({ ...toJobFilters(filters), search: query.trim() || undefined, limit: 24 });
    if (result.ok) {
      setJobs(result.data.data);
      setSummary(`${result.data.meta.total ?? result.data.data.length} jobs in the database`);
    }
  }

  async function runSemantic() {
    const result = await semantic.run({
      query: query.trim(),
      limit: 24,
      minScore: minScore ? Number(minScore) : undefined,
      filters: toJobFilters(filters),
    });
    if (result.ok) {
      setJobs(result.data.data);
      setSummary(
        `${result.data.meta.count ?? result.data.data.length} ranked by similarity · model ${
          result.data.meta.model ?? "n/a"
        }`,
      );
    }
  }

  function submit() {
    if (isSemantic) {
      if (!query.trim()) return;
      void runSemantic();
    } else {
      void runBrowse();
    }
  }

  // Load the first page of jobs when browsing, and clear stale results when the
  // user switches mode so the heading never lies about what is on screen.
  useEffect(() => {
    if (mode === "browse") {
      void runBrowse();
    } else {
      setJobs([]);
      setSummary(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {(["browse", "semantic"] as Mode[]).map((option) => (
              <button
                key={option}
                type="button"
                aria-pressed={mode === option}
                onClick={() => setMode(option)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  mode === option
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {option === "browse" ? "Browse all jobs" : "Semantic search"}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            {isSemantic
              ? "Your query is embedded and jobs are ranked by cosine similarity."
              : "Keyword + structured filters over the seeded job database."}
          </p>
        </div>

        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <input
            className={inputClass}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={
              isSemantic
                ? "e.g. remote backend engineer with Node.js, Postgres and AWS"
                : "Keyword search over titles and descriptions"
            }
          />
          <Button type="submit" loading={loading} disabled={isSemantic && !query.trim()}>
            {isSemantic ? "Search" : "Apply"}
          </Button>
        </form>

        <FilterControls value={filters} onChange={setFilters} />

        {isSemantic && (
          <div className="max-w-[12rem]">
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
        )}
      </Card>

      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            {isSemantic ? "Semantic results" : "All jobs"}
            {jobs.length > 0 && <span className="ml-2 font-normal text-slate-400">{jobs.length}</span>}
          </h2>
          {summary && <span className="text-xs text-slate-500">{summary}</span>}
        </div>

        <JobResults
          jobs={jobs}
          loading={loading}
          error={error}
          onRetry={submit}
          profileSkills={profileSkills}
          showScore={isSemantic}
          emptyTitle={isSemantic ? "No semantic results yet" : "No jobs found"}
          emptyDescription={
            isSemantic
              ? "Describe the role, stack or domain you want and run a semantic search."
              : "Try relaxing the filters or clearing the keyword."
          }
        />
      </section>
    </div>
  );
}
