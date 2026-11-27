import type { ReactNode } from "react";

type Tone = "default" | "match" | "missing" | "accent";

const TONES: Record<Tone, string> = {
  default: "bg-slate-100 text-slate-700",
  match: "bg-emerald-100 text-emerald-700 ring-1 ring-emerald-200",
  missing: "bg-slate-50 text-slate-500 ring-1 ring-slate-200",
  accent: "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200",
};

export default function Tag({
  children,
  tone = "default",
  title,
}: {
  children: ReactNode;
  tone?: Tone;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}
