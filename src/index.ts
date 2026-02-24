/** AI Prompt Bucket — TypeScript SDK for managing prompts via API. */

export { Client } from "./client.js";
export type { ClientConfig } from "./client.js";
export { configure, getPrompt } from "./drop-in.js";
export type {
  AnalysisFinding,
  AnalysisResult,
  APIResponse,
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
