import { apiRequest } from "./client";
import type { EmbeddingStats, HealthStatus } from "./types";

/** GET /health — backend liveness. */
export function getHealth() {
  return apiRequest<HealthStatus>("/health");
}

/** GET /embeddings/stats — vector counts + active provider config. */
export function getEmbeddingStats() {
  return apiRequest<{ data: EmbeddingStats }>("/embeddings/stats");
}

export type IndexTarget = "jobs" | "profiles" | "all";

/** POST /embeddings/index — (re)build vectors for jobs/profiles. */
export function indexEmbeddings(body: { target: IndexTarget; force?: boolean }) {
  return apiRequest<{ data: unknown[] }>("/embeddings/index", {
    method: "POST",
    body: JSON.stringify(body),
  });
}
