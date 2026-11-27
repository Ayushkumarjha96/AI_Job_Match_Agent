import { apiRequest, buildQuery } from "./client";
import type { ApiItemResponse, ApiListResponse, Job, JobFilters, JobInput } from "./types";

export interface ListJobsParams extends JobFilters {
  search?: string;
  limit?: number;
  offset?: number;
}

/** GET /jobs — browse with structured filters + pagination. */
export function listJobs(params: ListJobsParams = {}) {
  return apiRequest<ApiListResponse<Job>>(`/jobs${buildQuery({ ...params })}`);
}

export function getJob(id: number) {
  return apiRequest<ApiItemResponse<Job>>(`/jobs/${id}`);
}

export function createJob(input: JobInput) {
  return apiRequest<ApiItemResponse<Job>>("/jobs", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function updateJob(id: number, input: Partial<JobInput>) {
  return apiRequest<ApiItemResponse<Job>>(`/jobs/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export function deleteJob(id: number) {
  return apiRequest<void>(`/jobs/${id}`, { method: "DELETE" });
}
