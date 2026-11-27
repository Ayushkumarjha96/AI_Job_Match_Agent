import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { SENIORITY_LEVELS } from "../api/types";
import type { Profile, ProfileInput } from "../api/types";
import { humanize } from "../lib/format";
import Button from "./ui/Button";
import ErrorBanner from "./ui/ErrorBanner";
import { Field, inputClass } from "./ui/Field";

interface FormState {
  fullName: string;
  email: string;
  headline: string;
  location: string;
  summary: string;
  yearsExperience: string;
  seniority: string;
  skills: string;
  education: string;
  preferredLocations: string;
  remoteOk: boolean;
  desiredSalaryMin: string;
  desiredSalaryMax: string;
}

const EMPTY_FORM: FormState = {
  fullName: "",
  email: "",
  headline: "",
  location: "",
  summary: "",
  yearsExperience: "",
  seniority: "",
  skills: "",
  education: "",
  preferredLocations: "",
  remoteOk: true,
  desiredSalaryMin: "",
  desiredSalaryMax: "",
};

function fromProfile(profile: Profile): FormState {
  return {
    fullName: profile.fullName ?? "",
    email: profile.email ?? "",
    headline: profile.headline ?? "",
    location: profile.location ?? "",
    summary: profile.summary ?? "",
    yearsExperience: profile.yearsExperience != null ? String(profile.yearsExperience) : "",
    seniority: profile.seniority ?? "",
    skills: profile.skills.join(", "),
    education: profile.education.join("\n"),
    preferredLocations: profile.preferredLocations.join(", "),
    remoteOk: profile.remoteOk,
    desiredSalaryMin: profile.desiredSalaryMin != null ? String(profile.desiredSalaryMin) : "",
    desiredSalaryMax: profile.desiredSalaryMax != null ? String(profile.desiredSalaryMax) : "",
  };
}

const splitList = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

const splitLines = (value: string) =>
  value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

/** Validates + coerces the form into the API payload. */
export function toProfileInput(form: FormState): { input?: ProfileInput; error?: string } {
  const fullName = form.fullName.trim();
  if (fullName.length < 2) return { error: "Full name must be at least 2 characters." };

  const input: ProfileInput = {
    fullName,
    headline: form.headline.trim(),
    summary: form.summary.trim(),
    location: form.location.trim(),
    skills: splitList(form.skills),
    education: splitLines(form.education),
    preferredLocations: splitList(form.preferredLocations),
    remoteOk: form.remoteOk,
  };

  const email = form.email.trim();
  if (email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
    input.email = email;
  }

  const years = readOptionalInt(form.yearsExperience);
  if (years.error) return { error: "Years of experience must be a whole number." };
  if (years.value !== undefined) input.yearsExperience = years.value;

  const min = readOptionalInt(form.desiredSalaryMin);
  const max = readOptionalInt(form.desiredSalaryMax);
  if (min.error || max.error) return { error: "Salary values must be whole numbers." };
  if (min.value !== undefined) input.desiredSalaryMin = min.value;
  if (max.value !== undefined) input.desiredSalaryMax = max.value;
  if (min.value !== undefined && max.value !== undefined && max.value < min.value) {
    return { error: "Maximum salary must be greater than or equal to the minimum salary." };
  }

  if (form.seniority) input.seniority = form.seniority as ProfileInput["seniority"];

  return { input };
}

function readOptionalInt(raw: string): { value?: number; error?: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) return {};
  const value = Number(trimmed);
  if (!Number.isInteger(value) || value < 0) return { error: true };
  return { value };
}

interface ProfileFormProps {
  initial: Profile | null;
  saving: boolean;
  deleting: boolean;
  error: unknown;
  onSave: (input: ProfileInput) => void;
  onDelete?: () => void;
  onReset: () => void;
}

/** Create (no `initial`) or edit (`initial` set) a profile. */
export default function ProfileForm({
  initial,
  saving,
  deleting,
  error,
  onSave,
  onDelete,
  onReset,
}: ProfileFormProps) {
  const [form, setForm] = useState<FormState>(() => (initial ? fromProfile(initial) : EMPTY_FORM));
  const [formError, setFormError] = useState<string | null>(null);

  const initialId = initial?.id ?? null;
  useEffect(() => {
    setForm(initial ? fromProfile(initial) : EMPTY_FORM);
    setFormError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialId]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { input, error: validationError } = toProfileInput(form);
    if (!input) {
      setFormError(validationError ?? "Please review the highlighted fields.");
      return;
    }
    setFormError(null);
    onSave(input);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full name *">
          <input
            className={inputClass}
            value={form.fullName}
            onChange={(event) => update("fullName", event.target.value)}
            placeholder="Jane Doe"
          />
        </Field>
        <Field label="Email">
          <input
            className={inputClass}
            type="email"
            value={form.email}
            onChange={(event) => update("email", event.target.value)}
            placeholder="jane@example.com"
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Headline">
            <input
              className={inputClass}
              value={form.headline}
              onChange={(event) => update("headline", event.target.value)}
              placeholder="Senior Backend Engineer"
            />
          </Field>
        </div>
        <Field label="Location">
          <input
            className={inputClass}
            value={form.location}
            onChange={(event) => update("location", event.target.value)}
            placeholder="Berlin, Germany"
          />
        </Field>
        <Field label="Seniority">
          <select
            className={inputClass}
            value={form.seniority}
            onChange={(event) => update("seniority", event.target.value)}
          >
            <option value="">Not specified</option>
            {SENIORITY_LEVELS.map((level) => (
              <option key={level} value={level}>
                {humanize(level)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Years of experience">
          <input
            className={inputClass}
            type="number"
            min={0}
            value={form.yearsExperience}
            onChange={(event) => update("yearsExperience", event.target.value)}
            placeholder="7"
          />
        </Field>
        <Field label="Preferred locations" hint="Comma separated">
          <input
            className={inputClass}
            value={form.preferredLocations}
            onChange={(event) => update("preferredLocations", event.target.value)}
            placeholder="Berlin, Remote"
          />
        </Field>
        <div className="sm:col-span-2">
          <Field label="Skills" hint="Comma separated">
            <input
              className={inputClass}
              value={form.skills}
              onChange={(event) => update("skills", event.target.value)}
              placeholder="Node.js, TypeScript, PostgreSQL"
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Education" hint="One entry per line">
            <textarea
              className={`${inputClass} h-20 resize-y`}
              value={form.education}
              onChange={(event) => update("education", event.target.value)}
              placeholder="B.Sc. Computer Science, TU Berlin, 2016"
            />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label="Summary">
            <textarea
              className={`${inputClass} h-24 resize-y`}
              value={form.summary}
              onChange={(event) => update("summary", event.target.value)}
              placeholder="A short professional summary…"
            />
          </Field>
        </div>
        <Field label="Desired salary min">
          <input
            className={inputClass}
            type="number"
            min={0}
            value={form.desiredSalaryMin}
            onChange={(event) => update("desiredSalaryMin", event.target.value)}
            placeholder="90000"
          />
        </Field>
        <Field label="Desired salary max">
          <input
            className={inputClass}
            type="number"
            min={0}
            value={form.desiredSalaryMax}
            onChange={(event) => update("desiredSalaryMax", event.target.value)}
            placeholder="120000"
          />
        </Field>
      </div>

      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          checked={form.remoteOk}
          onChange={(event) => update("remoteOk", event.target.checked)}
        />
        Open to remote work
      </label>

      {formError && (
        <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">{formError}</p>
      )}
      {error != null && <ErrorBanner error={error} />}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button type="submit" loading={saving}>
          {initial ? "Save changes" : "Create profile"}
        </Button>
        {initial && (
          <Button type="button" variant="secondary" onClick={onReset}>
            New profile
          </Button>
        )}
        {initial && onDelete && (
          <Button
            type="button"
            variant="danger"
            loading={deleting}
            onClick={onDelete}
            className="ml-auto"
          >
            Delete profile
          </Button>
        )}
      </div>
    </form>
  );
}
