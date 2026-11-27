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

export interface ExtractDocxResult {
  text: string;
  characters: number;
}

/**
 * POST /profiles/extract-docx — the DOCX bytes are parsed server-side by
 * Mammoth's Node build, which is why `mammoth` must never be imported here.
 * The explicit content type overrides the JSON default of `apiRequest`.
 */
export function extractDocxText(file: File) {
  return apiRequest<ApiItemResponse<ExtractDocxResult>>("/profiles/extract-docx", {
    method: "POST",
    headers: { "content-type": "application/octet-stream" },
    body: file,
  });
}
