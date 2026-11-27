import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Job } from "../api/types";
import JobCard from "./JobCard";

const job: Job = {
  id: 1,
  title: "Senior Backend Engineer",
  company: "Acme",
  description: "Design and ship REST APIs.",
  location: "Berlin",
  remote: true,
  employmentType: "full-time",
  seniority: "senior",
  salaryMin: 90000,
  salaryMax: 120000,
  salaryCurrency: "EUR",
  skills: ["Node.js", "Postgres"],
  postedAt: null,
  source: "seed",
  createdAt: "",
  updatedAt: "",
};

describe("JobCard", () => {
  it("renders the title, company, salary and remote tag", () => {
    render(<JobCard job={job} />);
    expect(screen.getByText("Senior Backend Engineer")).toBeDefined();
    expect(screen.getByText("Acme")).toBeDefined();
    expect(screen.getByText(/€90k/)).toBeDefined();
    expect(screen.getByText("Remote")).toBeDefined();
  });

  it("shows the similarity score bar when a score is given", () => {
    render(<JobCard job={job} score={0.82} />);
    expect(screen.getByText(/82% · Strong match/)).toBeDefined();
  });

  it("hides the score bar when no score is given", () => {
    render(<JobCard job={job} />);
    expect(screen.queryByText(/similarity/)).toBeNull();
  });

  it("marks skills shared with the candidate profile", () => {
    render(<JobCard job={job} profileSkills={["node.js"]} />);
    expect(screen.getByText("✓ Node.js")).toBeDefined();
    expect(screen.getByText("Postgres")).toBeDefined();
    expect(screen.getByText("1/2 skills matched")).toBeDefined();
  });
});
