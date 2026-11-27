import type { EmbeddingStats } from "../api/types";
import Button from "./ui/Button";

interface HeaderProps {
  online: boolean;
  systemError: string | null;
  stats: EmbeddingStats | null;
  onRefresh: () => void;
  onIndexJobs: () => void;
  indexing: boolean;
  indexNote: string | null;
}

export default function Header({
  online,
  systemError,
  stats,
  onRefresh,
  onIndexJobs,
  indexing,
  indexNote,
}: HeaderProps) {
  const jobs = countByType(stats, "job");
  const profiles = countByType(stats, "profile");

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">AI Job Match Agent</h1>
          <p className="text-xs text-slate-500">
            Resume understanding · semantic search · match scoring
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${
              online ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${online ? "bg-emerald-500" : "bg-rose-500"}`}
            />
            {online ? "API connected" : "API offline"}
          </span>

          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
            Jobs indexed: <strong className="font-semibold">{jobs}</strong>
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-600">
            Profiles indexed: <strong className="font-semibold">{profiles}</strong>
          </span>
          {stats && (
            <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 font-mono text-slate-500 lg:inline">
              {stats.embeddingModel}
            </span>
          )}

          <Button size="sm" variant="secondary" type="button" onClick={onRefresh}>
            Refresh
          </Button>
          <Button size="sm" type="button" onClick={onIndexJobs} loading={indexing}>
            Index jobs
          </Button>
        </div>
      </div>

      {(systemError || indexNote) && (
        <div className="mx-auto max-w-7xl px-4 pb-3 sm:px-6 lg:px-8">
          {systemError && <p className="text-xs text-rose-600">{systemError}</p>}
          {indexNote && <p className="text-xs text-slate-500">{indexNote}</p>}
        </div>
      )}
    </header>
  );
}

function countByType(stats: EmbeddingStats | null, ownerType: "job" | "profile"): number {
  if (!stats?.groups) return 0;
  return stats.groups
    .filter((group) => group.ownerType === ownerType)
    .reduce((sum, group) => sum + group.count, 0);
}
