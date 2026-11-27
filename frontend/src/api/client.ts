/**
 * Thin fetch wrapper around the existing REST API.
 * - Base URL comes from VITE_API_BASE_URL (defaults to the dev-proxied /api/v1).
 * - Non-2xx responses are turned into an ApiError carrying the backend's
 *   `{ error: { message, details } }` shape, so components can render both the
 *   message and any Zod validation issues.
 */
const RAW_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api/v1";
const BASE_URL = RAW_BASE.replace(/\/+$/, "");

export interface ValidationIssue {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  readonly details?: unknown;
  readonly issues?: ValidationIssue[];

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
    const issues = toIssues(details);
    if (issues) this.issues = issues;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * The backend sends field-level validation failures as an array of
 * `{ field, message }` (400 from Zod, 422 from extraction). Normalise both the
 * array form and an `{ issues: [...] }` wrapper so the UI can list them.
 */
function toIssues(details: unknown): ValidationIssue[] | undefined {
  const source = Array.isArray(details)
    ? details
    : isRecord(details) && Array.isArray(details.issues)
      ? details.issues
      : null;
  if (!source) return undefined;

  const issues = source.filter(
    (item): item is ValidationIssue =>
      isRecord(item) && typeof item.field === "string" && typeof item.message === "string",
  );
  return issues.length > 0 ? issues : undefined;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Human-readable message for any thrown value. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const hasBody = init.body !== undefined;

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: {
        ...(hasBody ? { "content-type": "application/json" } : {}),
        ...(init.headers ?? {}),
      },
    });
  } catch {
    // Network-level failure (backend down, DNS, CORS...).
    throw new ApiError("Cannot reach the API. Make sure the backend is running on port 5000.", 0);
  }

  const text = await response.text();
  const body = text ? safeJson(text) : null;

  if (!response.ok) {
    const errObj = isRecord(body) && isRecord(body.error) ? body.error : null;
    const message =
      typeof errObj?.message === "string"
        ? errObj.message
        : `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, errObj?.details);
  }

  return body as T;
}

/** Serialise defined, non-empty values into a query string. */
export function buildQuery(
  params: Record<string, string | number | boolean | undefined>,
): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}
