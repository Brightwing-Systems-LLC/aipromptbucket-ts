/** AI Prompt Bucket API client. */

import { requestWithRetry } from "./http.js";
import type {
  AnalysisResult,
  APIResponse,
  CreateLabelOptions,
  CreatePromptOptions,
  CreateSnapshotOptions,
  HealthCheck,
  HealthScore,
  ImpactResult,
  Prompt,
  PromptLabel,
  PromptSummary,
  PromptVersion,
  RenderOptions,
  RenderResult,
  Snapshot,
  TeamLabel,
  UpdatePromptOptions,
} from "./types.js";

export interface ClientConfig {
  apiKey?: string;
  baseUrl?: string;
}

export class Client {
  private apiKey: string;
  private baseUrl: string;

  constructor(config: ClientConfig = {}) {
    this.apiKey =
      config.apiKey ?? process.env.AIPROMPTBUCKET_API_KEY ?? "";
    this.baseUrl = (
      config.baseUrl ??
      process.env.AIPROMPTBUCKET_URL ??
      "https://aipromptbucket.com"
    ).replace(/\/+$/, "");
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = {};
    if (this.apiKey) {
      h["Authorization"] = `Bearer ${this.apiKey}`;
    }
    return h;
  }

  private url(path: string): string {
    return `${this.baseUrl}/api/v1${path}`;
  }

  private async request(
    method: string,
    path: string,
    options?: {
      body?: Record<string, unknown>;
      params?: Record<string, string>;
    }
  ): Promise<{ statusCode: number; data: unknown }> {
    return requestWithRetry({
      method,
      url: this.url(path),
      headers: this.headers(),
      body: options?.body,
      params: options?.params,
    });
  }

  private static extractError(
    statusCode: number,
    data: unknown
  ): string {
    if (data && typeof data === "object" && "detail" in data) {
      return String((data as Record<string, unknown>).detail);
    }
    return `HTTP ${statusCode}`;
  }

  // ── Prompts ──

  async listPrompts(options?: {
    tag?: string;
    search?: string;
  }): Promise<APIResponse<PromptSummary[]>> {
    const params: Record<string, string> = {};
    if (options?.tag) params.tag = options.tag;
    if (options?.search) params.search = options.search;
    const { statusCode, data } = await this.request("GET", "/prompts/", {
      params: Object.keys(params).length ? params : undefined,
    });
    if (statusCode === 200 && Array.isArray(data)) {
      return { ok: true, statusCode, data: data as PromptSummary[] };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async getPrompt(slug: string): Promise<APIResponse<Prompt>> {
    const { statusCode, data } = await this.request("GET", `/prompts/${slug}`);
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as Prompt };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async createPrompt(
    options: CreatePromptOptions
  ): Promise<APIResponse<Prompt>> {
    const body: Record<string, unknown> = {
      name: options.name,
      slug: options.slug,
      template_text: options.templateText,
      description: options.description ?? "",
      template_format: options.templateFormat ?? "jinja2",
      tags: options.tags ?? [],
      change_note: options.changeNote ?? "Initial version",
    };
    if (options.variableSchema) body.variable_schema = options.variableSchema;
    if (options.parentPromptSlug)
      body.parent_prompt_slug = options.parentPromptSlug;

    const { statusCode, data } = await this.request("POST", "/prompts/", {
      body,
    });
    if (statusCode === 201 && data) {
      return { ok: true, statusCode, data: data as Prompt };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async updatePrompt(
    slug: string,
    options: UpdatePromptOptions
  ): Promise<APIResponse<Prompt>> {
    const body: Record<string, unknown> = {};
    if (options.name !== undefined) body.name = options.name;
    if (options.description !== undefined) body.description = options.description;
    if (options.tags !== undefined) body.tags = options.tags;
    if (options.variableSchema !== undefined)
      body.variable_schema = options.variableSchema;

    const { statusCode, data } = await this.request(
      "PUT",
      `/prompts/${slug}`,
      { body }
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as Prompt };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async deletePrompt(slug: string): Promise<APIResponse<null>> {
    const { statusCode, data } = await this.request(
      "DELETE",
      `/prompts/${slug}`
    );
    if (statusCode === 204) {
      return { ok: true, statusCode, data: null };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  // ── Versions ──

  async listVersions(
    slug: string
  ): Promise<APIResponse<PromptVersion[]>> {
    const { statusCode, data } = await this.request(
      "GET",
      `/prompts/${slug}/versions`
    );
    if (statusCode === 200 && Array.isArray(data)) {
      return { ok: true, statusCode, data: data as PromptVersion[] };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async getVersion(
    slug: string,
    versionNumber: number
  ): Promise<APIResponse<PromptVersion>> {
    const { statusCode, data } = await this.request(
      "GET",
      `/prompts/${slug}/versions/${versionNumber}`
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as PromptVersion };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async createVersion(
    slug: string,
    options: { templateText: string; changeNote?: string }
  ): Promise<APIResponse<PromptVersion>> {
    const body = {
      template_text: options.templateText,
      change_note: options.changeNote ?? "",
    };
    const { statusCode, data } = await this.request(
      "POST",
      `/prompts/${slug}/versions`,
      { body }
    );
    if (statusCode === 201 && data) {
      return { ok: true, statusCode, data: data as PromptVersion };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  // ── Rendering ──

  async render(
    slug: string,
    options?: RenderOptions
  ): Promise<APIResponse<RenderResult>> {
    const body = {
      label: options?.label ?? "latest",
      variables: options?.variables ?? {},
    };
    const { statusCode, data } = await this.request(
      "POST",
      `/prompts/${slug}/render`,
      { body }
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as RenderResult };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  // ── Promote / Rollback ──

  async promote(
    slug: string,
    options: { version: number; label: string }
  ): Promise<APIResponse<Prompt>> {
    const body = { version: options.version, label: options.label };
    const { statusCode, data } = await this.request(
      "POST",
      `/prompts/${slug}/promote`,
      { body }
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as Prompt };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async rollback(
    slug: string,
    options: { label: string }
  ): Promise<APIResponse<Prompt>> {
    const body = { label: options.label };
    const { statusCode, data } = await this.request(
      "POST",
      `/prompts/${slug}/rollback`,
      { body }
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as Prompt };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  // ── Labels ──

  async listLabels(): Promise<APIResponse<TeamLabel[]>> {
    const { statusCode, data } = await this.request("GET", "/labels/");
    if (statusCode === 200 && Array.isArray(data)) {
      return { ok: true, statusCode, data: data as TeamLabel[] };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async createLabel(
    options: CreateLabelOptions
  ): Promise<APIResponse<TeamLabel>> {
    const body = {
      name: options.name,
      is_protected: options.isProtected ?? false,
      description: options.description ?? "",
    };
    const { statusCode, data } = await this.request("POST", "/labels/", {
      body,
    });
    if (statusCode === 201 && data) {
      return { ok: true, statusCode, data: data as TeamLabel };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async deleteLabel(name: string): Promise<APIResponse<null>> {
    const { statusCode, data } = await this.request(
      "DELETE",
      `/labels/${name}`
    );
    if (statusCode === 204) {
      return { ok: true, statusCode, data: null };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async listPromptLabels(
    slug: string
  ): Promise<APIResponse<PromptLabel[]>> {
    const { statusCode, data } = await this.request(
      "GET",
      `/labels/prompts/${slug}`
    );
    if (statusCode === 200 && Array.isArray(data)) {
      return { ok: true, statusCode, data: data as PromptLabel[] };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async assignLabel(
    slug: string,
    options: { label: string; version: number }
  ): Promise<APIResponse<PromptLabel>> {
    const body = { label: options.label, version: options.version };
    const { statusCode, data } = await this.request(
      "POST",
      `/labels/prompts/${slug}`,
      { body }
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as PromptLabel };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async labelImpact(slug: string): Promise<APIResponse<ImpactResult>> {
    const { statusCode, data } = await this.request(
      "GET",
      `/labels/prompts/${slug}/impact`
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as ImpactResult };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  // ── Snapshots ──

  async listSnapshots(): Promise<APIResponse<Snapshot[]>> {
    const { statusCode, data } = await this.request("GET", "/snapshots/");
    if (statusCode === 200 && Array.isArray(data)) {
      return { ok: true, statusCode, data: data as Snapshot[] };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async createSnapshot(
    options: CreateSnapshotOptions
  ): Promise<APIResponse<Snapshot>> {
    const body = {
      name: options.name,
      description: options.description ?? "",
    };
    const { statusCode, data } = await this.request("POST", "/snapshots/", {
      body,
    });
    if (statusCode === 201 && data) {
      return { ok: true, statusCode, data: data as Snapshot };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async restoreSnapshot(
    snapshotId: string
  ): Promise<APIResponse<Snapshot>> {
    const { statusCode, data } = await this.request(
      "POST",
      `/snapshots/${snapshotId}/restore`
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as Snapshot };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  // ── Health Score ──

  async getHealth(slug: string): Promise<APIResponse<HealthScore>> {
    const { statusCode, data } = await this.request(
      "GET",
      `/prompts/${slug}/health`
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as HealthScore };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async refreshHealth(slug: string): Promise<APIResponse<HealthScore>> {
    const { statusCode, data } = await this.request(
      "POST",
      `/prompts/${slug}/health/refresh`
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as HealthScore };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  // ── Analysis ──

  async listAnalysis(options?: {
    limit?: number;
  }): Promise<APIResponse<AnalysisResult[]>> {
    const params: Record<string, string> = {};
    if (options?.limit) params.limit = String(options.limit);
    const { statusCode, data } = await this.request("GET", "/analysis/", {
      params: Object.keys(params).length ? params : undefined,
    });
    if (statusCode === 200 && Array.isArray(data)) {
      return { ok: true, statusCode, data: data as AnalysisResult[] };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  async runAnalysis(): Promise<APIResponse<AnalysisResult>> {
    const { statusCode, data } = await this.request(
      "POST",
      "/analysis/run"
    );
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as AnalysisResult };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }

  // ── System ──

  async healthCheck(): Promise<APIResponse<HealthCheck>> {
    const { statusCode, data } = await this.request("GET", "/health");
    if (statusCode === 200 && data) {
      return { ok: true, statusCode, data: data as HealthCheck };
    }
    return {
      ok: false,
      statusCode,
      error: Client.extractError(statusCode, data),
    };
  }
}
