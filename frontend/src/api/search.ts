import { apiRequest } from "./client";
import type { SemanticSearchInput, SemanticSearchResult } from "./types";

/** POST /search/semantic — rank jobs by similarity to a query or a profile. */
export function semanticSearchJobs(input: SemanticSearchInput) {
  return apiRequest<SemanticSearchResult>("/search/semantic", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
