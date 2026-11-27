import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Profile } from "../api/types";
import ProfileTab from "./ProfileTab";

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

const extractedProfile: Profile = {
  id: 7,
  fullName: "Jane Doe",
  email: "jane@example.com",
  headline: "Senior Backend Engineer",
  summary: null,
  resumeText: "Jane Doe…",
  location: "Berlin",
  skills: ["Node.js", "PostgreSQL"],
  education: [],
  yearsExperience: 7,
  seniority: "senior",
  preferredLocations: [],
  remoteOk: true,
  desiredSalaryMin: null,
  desiredSalaryMax: null,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const RESUME = "Jane Doe — Senior Backend Engineer with 7 years of Node.js experience.";

function renderTab(overrides: Partial<Parameters<typeof ProfileTab>[0]> = {}) {
  const props = {
    profiles: [] as Profile[],
    activeProfileId: null as number | null,
    activeProfile: null as Profile | null,
    onSelectProfile: vi.fn(),
    onProfilesChanged: vi.fn(async () => {}),
    onViewMatches: vi.fn(),
    ...overrides,
  };
  render(<ProfileTab {...props} />);
  return props;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ProfileTab", () => {
  it("extracts a resume, refreshes the profile list and activates the new profile", async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse(
        { data: extractedProfile, meta: { model: "mock:extractor", attempts: 1, embedded: true } },
        201,
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const props = renderTab();

    fireEvent.change(screen.getByPlaceholderText(/paste your resume/i), {
      target: { value: RESUME },
    });
    fireEvent.click(screen.getByRole("button", { name: /extract & save profile/i }));

    await waitFor(() => expect(props.onSelectProfile).toHaveBeenCalledWith(7));
    expect(props.onProfilesChanged).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/profiles/extract"),
      expect.objectContaining({ method: "POST" }),
    );
    expect(screen.getByText(/Extracted .*Jane Doe/)).toBeDefined();
  });

  it("shows the API error and its field issues when extraction fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse(
          {
            error: {
              message: "Could not determine a candidate name from the resume",
              details: [{ field: "fullName", message: "Required (not found in the resume)" }],
            },
          },
          422,
        ),
      ),
    );

    const props = renderTab();

    fireEvent.change(screen.getByPlaceholderText(/paste your resume/i), {
      target: { value: RESUME },
    });
    fireEvent.click(screen.getByRole("button", { name: /extract & save profile/i }));

    await waitFor(() => expect(screen.getByRole("alert")).toBeDefined());
    expect(screen.getByText(/Could not determine a candidate name/)).toBeDefined();
    expect(screen.getByText("fullName")).toBeDefined();
    expect(props.onSelectProfile).not.toHaveBeenCalled();
  });

  it("renders the empty profile state when nothing is selected", () => {
    renderTab();
    expect(screen.getByText("No profiles yet")).toBeDefined();
    expect(screen.getByText("No profile selected")).toBeDefined();
  });
});
