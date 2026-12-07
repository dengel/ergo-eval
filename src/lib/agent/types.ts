import type { ModelKey } from "../types";

export type AgentRunStatus = "running" | "completed" | "failed";
export type AgentAttemptStatus = "running" | "completed" | "failed" | "harness-error";
export type AgentExecutor = "docker" | "local-unsafe";

export interface AgentTaskDefinition {
  id: string;
  title: string;
  category: string;
  difficulty: "Easy" | "Medium" | "Hard";
  description: string;
  prompt: string;
  testCommand: string;
  timeLimitSeconds: number;
  maxSteps: number;
  maxOutputTokensPerTurn: number;
}

export interface ToolTraceEntry {
  step: number;
  tool: string;
  input: Record<string, unknown>;
  output: string;
  durationMs: number;
  isError: boolean;
}

export interface AgentAttempt {
  id: string;
  taskId: string;
  modelKey: ModelKey;
  status: AgentAttemptStatus;
  startedAt: string;
  completedAt?: string;
  executor: AgentExecutor;
  workspacePath?: string;
  steps: number;
  toolCalls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  passed: boolean;
  testsPassed: number;
  testsFailed: number;
  testsTotal: number;
  testOutput?: string;
  finalMessage?: string;
  error?: string;
  trace: ToolTraceEntry[];
}

export interface AgentRun {
  id: string;
  name: string;
  createdAt: string;
  status: AgentRunStatus;
  executor: AgentExecutor;
  models: ModelKey[];
  taskIds: string[];
  repetitions: number;
  attempts: AgentAttempt[];
  archived?: boolean;
  sourceRunIds?: string[];
  consolidationNote?: string;
}

export interface AgentRunRequest {
  name?: string;
  models: ModelKey[];
  taskIds: string[];
  repetitions?: number;
}
