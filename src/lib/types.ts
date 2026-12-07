export type ModelKey = "ergo" | "gpt" | "claude";
export type Provider = "bedrock" | "openai" | "anthropic";
export type RunMode = "live" | "demo";

export interface ModelConfig {
  key: ModelKey;
  name: string;
  provider: Provider;
  providerLabel: string;
  modelId: string;
  description: string;
  inputPrice: number;
  outputPrice: number;
  color: string;
}

export interface PublicModel extends ModelConfig {
  configured: boolean;
}

export type Grader =
  | { kind: "exact"; expected: string }
  | { kind: "json"; expected: unknown }
  | { kind: "checks"; checks: { label: string; pattern: string }[] }
  | { kind: "word-count"; count: number; required: string[] };

export interface EvalTask {
  id: string;
  title: string;
  category: "Coding" | "Reasoning" | "Extraction" | "Instruction following";
  description: string;
  prompt: string;
  grader: Grader;
  estimatedInputTokens: number;
}

export type TaskSummary = Omit<EvalTask, "prompt" | "grader">;

export interface TaskResult {
  taskId: string;
  modelKey: ModelKey;
  output: string;
  score: number;
  passed: boolean;
  latencyMs: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  status: "success" | "error";
  error?: string;
}

export interface EvalRun {
  id: string;
  name: string;
  createdAt: string;
  isDemo: boolean;
  models: ModelKey[];
  taskIds: string[];
  results: TaskResult[];
}

export interface RunRequest {
  name?: string;
  models: ModelKey[];
  taskIds: string[];
  mode: RunMode;
  maxTokens?: number;
}