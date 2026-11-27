import type { Job } from "../api/types";
import EmptyState from "./ui/EmptyState";
import ErrorBanner from "./ui/ErrorBanner";
import Spinner from "./ui/Spinner";
import JobCard from "./JobCard";

/** A job row optionally carrying a semantic-search score. */
export type ResultJob = Job & { score?: number };

interface JobResultsProps {
  jobs: ResultJob[];
  loading: boolean;
  error: unknown;
  onRetry?: () => void;
  profileSkills?: string[];
  showScore?: boolean;
  emptyTitle: string;
  emptyDescription?: string;
}

/**
 * Renders the three required result states — loading, error and empty — plus
 * the responsive grid of job cards. Shared by the search and matches tabs.
 */
export default function JobResults({
  jobs,
  loading,
  error,
  onRetry,
  profileSkills,
  showScore = false,
  emptyTitle,
  emptyDescription,
}: JobResultsProps) {
  if (loading && jobs.length === 0) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white py-12 text-sm text-slate-500">
        <Spinner className="h-4 w-4" />
        Loading jobs…
      </div>
    );
  }

  if (error && jobs.length === 0) {
    return <ErrorBanner error={error} onRetry={onRetry} />;
  }

  if (jobs.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="space-y-3">
      {error != null && <ErrorBanner error={error} onRetry={onRetry} />}
      {loading && <p className="text-xs text-slate-400">Refreshing…</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {jobs.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            score={showScore ? job.score : undefined}
            profileSkills={profileSkills}
          />
        ))}
      </div>
    </div>
  );
}
