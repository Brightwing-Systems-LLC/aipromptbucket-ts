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

// ── Cache types ──

/**
 * Pluggable persistent cache backend (e.g. Redis, file system, SQLite).
 * The SDK uses this as a secondary layer behind the in-memory cache.
 */
export interface CacheStore {
  /** Return the cached value or null if missing/expired. */
  get(key: string): Promise<string | null>;
  /** Store a value. `ttlSeconds` is advisory — implementations may ignore it. */
  set(key: string, value: string, ttlSeconds?: number): Promise<void>;
}

/** Emitted by the SDK for observability into cache behavior. */
export interface CacheEvent {
  type:
    | "hit"           // Fresh cache hit
    | "stale"         // Stale value returned (revalidation pending)
    | "miss"          // No cache, fetching from API
    | "refresh"       // Background revalidation completed
    | "fallback"      // Using registered or inline fallback
    | "circuit_open"; // Circuit breaker prevented API call
  slug: string;
  label: string;
  timestamp: number;
}

// ── Drop-in function types ──

export interface GetPromptOptions {
  variables?: Record<string, string>;
  label?: string;
  fallback?: string;
  /** Seconds the cached value is considered fresh. */
  ttl?: number;
  /** Seconds a stale cached value remains usable after TTL expires (overrides global). */
  staleTtl?: number;
  apiKey?: string;
  baseUrl?: string;
}

export interface ConfigureOptions {
  apiKey?: string;
  baseUrl?: string;
  defaultLabel?: string;
  /** Default TTL in seconds for fresh cache entries. */
  defaultTtl?: number;
  /**
   * How long (seconds) a stale cache entry remains usable after its TTL expires.
   * Default: 3600 (1 hour). Set to 0 to disable stale-while-revalidate.
   */
  staleTtl?: number;
  /** Circuit breaker configuration, or `false` to disable. Enabled by default. */
  circuitBreaker?: { threshold?: number; resetTimeout?: number } | false;
  /** Optional persistent cache backend. */
  cacheStore?: CacheStore;
  /** Callback invoked on cache events for observability/logging. */
  onCacheStatus?: (event: CacheEvent) => void;
}
