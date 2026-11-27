import { matchTone } from "../../lib/match";

/** Similarity score visualised as a labelled progress bar. */
export default function ScoreBar({ percent }: { percent: number }) {
  const tone = matchTone(percent);
  return (
    <div className="w-full">
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className={`rounded-full px-2 py-0.5 font-semibold ${tone.className}`}>
          {percent}% · {tone.label}
        </span>
        <span className="text-slate-400">similarity</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-indigo-500 transition-all"
          style={{ width: `${Math.max(2, percent)}%` }}
        />
      </div>
    </div>
  );
}
