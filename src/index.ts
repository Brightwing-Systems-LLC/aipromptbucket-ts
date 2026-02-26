/** AI Prompt Bucket — TypeScript SDK for managing prompts via API. */

export { Client } from "./client.js";
export type { ClientConfig } from "./client.js";
export {
  configure,
  getPrompt,
  registerFallback,
  warmPrompts,
} from "./drop-in.js";
export { PromptCache } from "./cache.js";
export { CircuitBreaker } from "./circuit-breaker.js";
export type { CircuitState } from "./circuit-breaker.js";
export type {
  AnalysisFinding,
  AnalysisResult,
  APIResponse,
  CacheEvent,
  CacheStore,
  ConfigureOptions,
  CreateLabelOptions,
  CreatePromptOptions,
  CreateSnapshotOptions,
  GetPromptOptions,
  HealthCheck,
  HealthScore,
  ImpactResult,
  LabelInfo,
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
