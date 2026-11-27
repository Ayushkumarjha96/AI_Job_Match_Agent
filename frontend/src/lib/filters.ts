import type { EmploymentType, JobFilters, SeniorityLevel } from "../api/types";

/** String-based filter state (mirrors form inputs) for the filter controls. */
export interface FiltersState {
  location: string;
  remote: "" | "true" | "false";
  seniority: string;
  employmentType: string;
  minSalary: string;
}

export const EMPTY_FILTERS: FiltersState = {
  location: "",
  remote: "",
  seniority: "",
  employmentType: "",
  minSalary: "",
};

/** Convert the form state into the JobFilters payload the API expects. */
export function toJobFilters(state: FiltersState): JobFilters {
  const filters: JobFilters = {};
  if (state.location.trim()) filters.location = state.location.trim();
  if (state.remote === "true") filters.remote = true;
  if (state.remote === "false") filters.remote = false;
  if (state.seniority) filters.seniority = state.seniority as SeniorityLevel;
  if (state.employmentType) filters.employmentType = state.employmentType as EmploymentType;
  if (state.minSalary.trim()) {
    const value = Number(state.minSalary);
    if (!Number.isNaN(value)) filters.minSalary = value;
  }
  return filters;
}

export function hasActiveFilters(state: FiltersState): boolean {
  return Object.values(state).some((value) => value !== "");
}
