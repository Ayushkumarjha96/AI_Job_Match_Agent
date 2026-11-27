import { describe, expect, it } from "vitest";
import { EMPTY_FILTERS, hasActiveFilters, toJobFilters } from "./filters";

describe("filter mapping", () => {
  it("drops empty values", () => {
    expect(toJobFilters(EMPTY_FILTERS)).toEqual({});
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
  });

  it("coerces form state into the API filter payload", () => {
    expect(
      toJobFilters({
        location: " Berlin ",
        remote: "true",
        seniority: "senior",
        employmentType: "full-time",
        minSalary: "90000",
      }),
    ).toEqual({
      location: "Berlin",
      remote: true,
      seniority: "senior",
      employmentType: "full-time",
      minSalary: 90000,
    });
  });

  it("maps on-site to remote:false and ignores a non-numeric salary", () => {
    expect(toJobFilters({ ...EMPTY_FILTERS, remote: "false", minSalary: "abc" })).toEqual({
      remote: false,
    });
  });

  it("reports active filters when any field is set", () => {
    expect(hasActiveFilters({ ...EMPTY_FILTERS, location: "Paris" })).toBe(true);
  });
});
