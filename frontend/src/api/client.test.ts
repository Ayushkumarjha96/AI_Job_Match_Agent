import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest, buildQuery, errorMessage } from "./client";

function mockResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

async function captureError(path = "/profiles", init: RequestInit = { method: "POST", body: "{}" }) {
  try {
    await apiRequest(path, init);
    throw new Error("expected the request to reject");
  } catch (error) {
    return error as ApiError;
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("returns the parsed JSON envelope on success", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => mockResponse({ data: [{ id: 1 }], meta: { count: 1 } })));

    const result = await apiRequest<{ data: Array<{ id: number }> }>("/jobs");
    expect(result.data[0].id).toBe(1);
  });

  it("sends a JSON content-type header only when there is a body", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => mockResponse({ data: {} }));
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest("/profiles");
    expect(fetchMock.mock.calls[0][1]).not.toMatchObject({
      headers: expect.objectContaining({ "content-type": "application/json" }),
    });

    await apiRequest("/profiles", { method: "POST", body: "{}" });
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      headers: expect.objectContaining({ "content-type": "application/json" }),
    });
  });

  it("turns a 400 validation failure into an ApiError with field issues", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        mockResponse(
          {
            error: {
              message: "Validation failed",
              details: [{ field: "fullName", message: "Too small" }],
            },
          },
          400,
        ),
      ),
    );

    const error = await captureError();
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.message).toBe("Validation failed");
    expect(error.issues).toEqual([{ field: "fullName", message: "Too small" }]);
  });

  it("turns a 422 extraction failure into an ApiError with field issues", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        mockResponse(
          {
            error: {
              message: "Could not determine a candidate name",
              details: [{ field: "fullName", message: "Required" }],
            },
          },
          422,
        ),
      ),
    );

    const error = await captureError("/profiles/extract", { method: "POST", body: "{}" });
    expect(error.status).toBe(422);
    expect(error.issues?.[0].field).toBe("fullName");
  });

  it("reports a network failure as status 0 with a helpful message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    const error = await captureError("/health", {});
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(0);
    expect(errorMessage(error)).toMatch(/Cannot reach the API/);
  });

  it("falls back to a generic message when the error body is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          ({
            ok: false,
            status: 500,
            text: async () => "<html>boom</html>",
          }) as unknown as Response,
      ),
    );

    const error = await captureError("/jobs", {});
    expect(error.message).toBe("Request failed with status 500");
  });
});

describe("buildQuery", () => {
  it("serialises defined values and skips empty ones", () => {
    expect(buildQuery({ search: "node", remote: true, skip: undefined, blank: "" })).toBe(
      "?search=node&remote=true",
    );
  });

  it("returns an empty string when nothing is set", () => {
    expect(buildQuery({ a: undefined, b: "" })).toBe("");
  });
});
