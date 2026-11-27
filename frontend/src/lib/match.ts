/** Skills the candidate has that the job also asks for (case-insensitive). */
export function matchedSkills(profileSkills: string[] = [], jobSkills: string[] = []): string[] {
  const owned = new Set(profileSkills.map((skill) => skill.toLowerCase().trim()));
  return jobSkills.filter((skill) => owned.has(skill.toLowerCase().trim()));
}

/** Skills the job wants that the candidate does not list. */
export function missingSkills(profileSkills: string[] = [], jobSkills: string[] = []): string[] {
  const owned = new Set(profileSkills.map((skill) => skill.toLowerCase().trim()));
  return jobSkills.filter((skill) => !owned.has(skill.toLowerCase().trim()));
}

/** Cosine similarity (0..1) -> 0..100 for display. */
export function matchPercent(score: number): number {
  return Math.round(Math.max(0, Math.min(1, score)) * 100);
}

/** Qualitative label + tailwind classes for a match percentage. */
export function matchTone(percent: number): { label: string; className: string } {
  if (percent >= 70) return { label: "Strong match", className: "bg-emerald-100 text-emerald-700" };
  if (percent >= 45) return { label: "Good match", className: "bg-sky-100 text-sky-700" };
  if (percent >= 25) return { label: "Fair match", className: "bg-amber-100 text-amber-700" };
  return { label: "Weak match", className: "bg-slate-100 text-slate-600" };
}
