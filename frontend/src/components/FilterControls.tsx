import { EMPLOYMENT_TYPES, SENIORITY_LEVELS } from "../api/types";
import type { FiltersState } from "../lib/filters";
import { EMPTY_FILTERS, hasActiveFilters } from "../lib/filters";
import { humanize } from "../lib/format";
import Button from "./ui/Button";
import { Field, inputClass } from "./ui/Field";

interface FilterControlsProps {
  value: FiltersState;
  onChange: (next: FiltersState) => void;
}

/** Structured job filters shared by the search and matches tabs. */
export default function FilterControls({ value, onChange }: FilterControlsProps) {
  const set = <K extends keyof FiltersState>(key: K, next: FiltersState[K]) =>
    onChange({ ...value, [key]: next });

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <Field label="Location">
        <input
          className={inputClass}
          placeholder="e.g. Berlin"
          value={value.location}
          onChange={(event) => set("location", event.target.value)}
        />
      </Field>

      <Field label="Work mode">
        <select
          className={inputClass}
          value={value.remote}
          onChange={(event) => set("remote", event.target.value as FiltersState["remote"])}
        >
          <option value="">Any</option>
          <option value="true">Remote only</option>
          <option value="false">On-site</option>
        </select>
      </Field>

      <Field label="Seniority">
        <select
          className={inputClass}
          value={value.seniority}
          onChange={(event) => set("seniority", event.target.value)}
        >
          <option value="">Any</option>
          {SENIORITY_LEVELS.map((level) => (
            <option key={level} value={level}>
              {humanize(level)}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Employment type">
        <select
          className={inputClass}
          value={value.employmentType}
          onChange={(event) => set("employmentType", event.target.value)}
        >
          <option value="">Any</option>
          {EMPLOYMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {humanize(type)}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Min salary">
        <input
          className={inputClass}
          type="number"
          min={0}
          placeholder="e.g. 80000"
          value={value.minSalary}
          onChange={(event) => set("minSalary", event.target.value)}
        />
      </Field>

      {hasActiveFilters(value) && (
        <div className="col-span-2 flex items-end sm:col-span-3 lg:col-span-5">
          <Button variant="ghost" size="sm" type="button" onClick={() => onChange(EMPTY_FILTERS)}>
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}
