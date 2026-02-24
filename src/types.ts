/** Response types for the AI Prompt Bucket API. */

export interface APIResponse<T> {
  ok: boolean;
  statusCode: number;
  data?: T;
  error?: string;
}

// ── Prompt types ──

export interface LabelInfo {
  label_name: string;
  version_number: number;
  is_system: boolean;
  updated_at: string;
}

export interface Prompt {
  id: string;
  slug: string;
  name: string;
  description: string;
  template_format: string;
  tags: string[];
  variable_schema: Record<string, unknown> | null;
  parent_prompt_slug: string | null;
  version_count: number;
  labels: LabelInfo[];
  created_at: string;
  updated_at: string;
}

export interface PromptSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  template_format: string;
  tags: string[];
  version_count: number;
  updated_at: string;
}

export interface PromptVersion {
  id: string;
  version_number: number;
  template_text: string;
  change_note: string;
  created_by: string | null;
  created_at: string;
}

export interface RenderResult {
  rendered_text: string;
  token_estimate: number;
  version_number: number;
  label: string;
}

// ── Label types ──

export interface TeamLabel {
  id: string;
  name: string;
  is_protected: boolean;
  is_system: boolean;
  description: string;
  created_at: string;
}

export interface PromptLabel {
  label_name: string;
  version_number: number;
  is_system: boolean;
  updated_at: string;
}

export interface ImpactResult {
  prompt_slug: string;
  affected_prompts: Record<string, unknown>[];
  affected_count: number;
}

// ── Snapshot types ──

export interface Snapshot {
  id: string;
  name: string;
  description: string;
  created_by: string | null;
  created_at: string;
}

// ── Health Score types ──

export interface HealthScore {
  overall_grade: string;
  overall_score: number;
  completeness_score: number;
  maintenance_score: number;
  deployment_score: number;
  coverage_score: number;
  detail: Record<string, unknown>;
  computed_at: string;
}

// ── Analysis types ──

export interface AnalysisFinding {
  type: string;
  severity: string;
  message: string;
  prompt_slugs: string[];
  detail: Record<string, unknown>;
}

export interface AnalysisResult {
  id: string;
  analysis_type: string;
  findings: AnalysisFinding[];
  summary: string;
  created_at: string;
}

// ── System types ──

export interface HealthCheck {
  status: string;
  version: string;
  timestamp: string;
}

// ── Request types ──

export interface CreatePromptOptions {
  name: string;
  slug: string;
  templateText: string;
  description?: string;
  templateFormat?: string;
  tags?: string[];
  changeNote?: string;
  variableSchema?: Record<string, unknown>;
  parentPromptSlug?: string;
}

export interface UpdatePromptOptions {
  name?: string;
  description?: string;
  tags?: string[];
  variableSchema?: Record<string, unknown>;
}

export interface RenderOptions {
  label?: string;
  variables?: Record<string, string>;
}

export interface CreateLabelOptions {
  name: string;
  isProtected?: boolean;
  description?: string;
}

export interface CreateSnapshotOptions {
  name: string;
  description?: string;
}

// ── Drop-in function types ──

export interface GetPromptOptions {
  variables?: Record<string, string>;
  label?: string;
  fallback?: string;
  ttl?: number;
  apiKey?: string;
  baseUrl?: string;
}

export interface ConfigureOptions {
  apiKey?: string;
  baseUrl?: string;
  defaultLabel?: string;
  defaultTtl?: number;
}
