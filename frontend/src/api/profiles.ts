import { apiRequest, buildQuery } from "./client";
import type {
  ApiItemResponse,
  ApiListResponse,
  ExtractResumeInput,
  ExtractResult,
  Profile,
  ProfileInput,
} from "./types";

export interface ListProfilesParams {
  limit?: number;
  offset?: number;
}

export function listProfiles(params: ListProfilesParams = {}) {
  return apiRequest<ApiListResponse<Profile>>(`/profiles${buildQuery({ ...params })}`);
}

export function getProfile(id: number) {
  return apiRequest<ApiItemResponse<Profile>>(`/profiles/${id}`);
}

export function createProfile(input: ProfileInput) {
  return apiRequest<ApiItemResponse<Profile>>("/profiles", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateProfile(id: number, input: Partial<ProfileInput>) {
  return apiRequest<ApiItemResponse<Profile>>(`/profiles/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteProfile(id: number) {
  return apiRequest<void>(`/profiles/${id}`, { method: "DELETE" });
}

/** POST /profiles/extract — LLM extraction from raw resume text. */
export function extractProfile(input: ExtractResumeInput) {
  return apiRequest<ExtractResult>("/profiles/extract", {
    method: "POST",
    body: JSON.stringify(input),
  });
}
