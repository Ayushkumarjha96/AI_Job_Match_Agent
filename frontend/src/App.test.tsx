import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import App from "./App";

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("App", () => {
  it("reports the API as connected and shows indexed job/profile counts", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("/health")) {
          return jsonResponse({ status: "ok", uptime: 1.5, timestamp: "2026-01-01T00:00:00.000Z" });
        }
        if (url.includes("/embeddings/stats")) {
          return jsonResponse({
            data: {
              vectorStore: "local",
              embeddingProvider: "local",
              embeddingModel: "local:hashing-256",
              groups: [
                { ownerType: "job", model: "local:hashing-256", dimensions: 256, count: 50 },
                { ownerType: "profile", model: "local:hashing-256", dimensions: 256, count: 2 },
              ],
            },
          });
        }
        if (url.includes("/profiles")) return jsonResponse({ data: [], meta: { total: 0, count: 0 } });
        return jsonResponse({}, 404);
      }),
    );

    render(<App />);

    await waitFor(() => expect(screen.getByText(/API connected/)).toBeDefined());
    expect(screen.getByText(/Jobs indexed/).textContent).toContain("50");
    expect(screen.getByText(/Profiles indexed/).textContent).toContain("2");
  });

  it("shows the offline pill when the API cannot be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    render(<App />);

    await waitFor(() => expect(screen.getByText(/API offline/)).toBeDefined());
    expect(screen.getByText(/Cannot reach the API/)).toBeDefined();
  });
});
