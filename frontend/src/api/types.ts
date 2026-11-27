export type SeniorityLevel = "intern" | "junior" | "mid" | "senior" | "lead";
export type EmploymentType = "full-time" | "part-time" | "contract" | "internship";

export const SENIORITY_LEVELS: SeniorityLevel[] = ["intern", "junior", "mid", "senior", "lead"];
export const EMPLOYMENT_TYPES: EmploymentType[] = [
  "full-time",
  "part-time",
  "contract",
  "internship",
];

/** Row shape returned by GET /jobs and POST /search/semantic. */
export interface Job {
  id: number;
  title: string;
  company: string;
  description: string;
  location: string | null;
  remote: boolean;
  employmentType: EmploymentType | null;
  seniority: SeniorityLevel | null;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  skills: string[];
  postedAt: string | null;
  source: string;
  createdAt: string;
  updatedAt: string;
}

/** A job returned from semantic search carries a cosine similarity score. */
export interface ScoredJob extends Job {
  score: number;
}

/** Row shape returned by the /profiles endpoints. */
export interface Profile {
  id: number;
  fullName: string;
  email: string | null;
  headline: string | null;
  summary: string | null;
  resumeText: string | null;
  location: string | null;
  skills: string[];
  education: string[];
  yearsExperience: number | null;
  seniority: SeniorityLevel | null;
  preferredLocations: string[];
  remoteOk: boolean;
  desiredSalaryMin: number | null;
  desiredSalaryMax: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiMeta {
  total?: number;
  count?: number;
  limit?: number;
  offset?: number;
  mode?: "query" | "profile";
  filtered?: boolean;
  model?: string;
}

export interface ApiListResponse<T> {
  data: T[];
  meta: ApiMeta;
}

export interface ApiItemResponse<T> {
  data: T;
}

/** Response of POST /profiles/extract (adds extraction metadata). */
export interface ExtractResult {
  data: Profile;
  meta: { model: string; attempts: number; embedded: boolean };
}

export interface SemanticSearchResult {
  data: ScoredJob[];
  meta: ApiMeta;
}

export interface HealthStatus {
  status: string;
  uptime: number;
  timestamp: string;
}

export interface EmbeddingGroup {
  ownerType: "job" | "profile";
  model: string;
  dimensions: number;
  count: number;
}

export interface EmbeddingStats {
  vectorStore: string;
  embeddingProvider: string;
  embeddingModel: string;
  groups: EmbeddingGroup[];
}

/** Structured filters shared by GET /jobs and POST /search/semantic. */
export interface JobFilters {
  location?: string;
  remote?: boolean;
  seniority?: SeniorityLevel;
  employmentType?: EmploymentType;
  minSalary?: number;
}

export interface JobInput {
  title: string;
  company: string;
  description: string;
  location?: string;
  remote?: boolean;
  employmentType?: EmploymentType;
  seniority?: SeniorityLevel;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  skills?: string[];
  postedAt?: string;
  source?: string;
}

export interface ProfileInput {
  fullName: string;
  email?: string;
  headline?: string;
  summary?: string;
  resumeText?: string;
  location?: string;
  skills?: string[];
  education?: string[];
  yearsExperience?: number;
  seniority?: SeniorityLevel;
  preferredLocations?: string[];
  remoteOk?: boolean;
  desiredSalaryMin?: number;
  desiredSalaryMax?: number;
}

export interface ExtractResumeInput {
  resumeText: string;
  fullName?: string;
  email?: string;
}

export interface SemanticSearchInput {
  query?: string;
  profileId?: number;
  limit?: number;
  minScore?: number;
  filters?: JobFilters;
}
