import { describe, expect, it } from "vitest";
import { matchedSkills, matchPercent, matchTone, missingSkills } from "./match";

describe("match helpers", () => {
  it("finds skill overlap case-insensitively", () => {
    expect(matchedSkills(["Node.js", "React"], ["react", "Postgres"])).toEqual(["react"]);
    expect(matchedSkills([], ["Go"])).toEqual([]);
    expect(matchedSkills(["Go"], [])).toEqual([]);
  });

  it("lists the job's skills the profile does not list", () => {
    expect(missingSkills(["Node.js"], ["Node.js", "AWS"])).toEqual(["AWS"]);
  });

  it("scales and clamps a cosine score to a percentage", () => {
    expect(matchPercent(0.734)).toBe(73);
    expect(matchPercent(1.4)).toBe(100);
    expect(matchPercent(-0.2)).toBe(0);
  });

  it("returns a labelled tone per band", () => {
    expect(matchTone(80).label).toBe("Strong match");
    expect(matchTone(50).label).toBe("Good match");
    expect(matchTone(30).label).toBe("Fair match");
    expect(matchTone(10).label).toBe("Weak match");
  });
});
