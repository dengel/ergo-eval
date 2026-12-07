import type { AgentAttempt, AgentRun } from "./types";

export interface AttemptStats {
  attempts: number;
  solved: number;
  successRate: number;
  successRateLow: number;
  successRateHigh: number;
  meanCost: number;
  totalCost: number;
  costPerSuccess: number | null;
  meanLatencyMs: number;
  latencyStdDevMs: number;
  meanOutputTokens: number;
  consistency: number;
}

export interface TaskModelStats {
  taskId: string;
  modelKey: string;
  attempts: number;
  solved: number;
  successRate: number;
  meanLatencyMs: number;
  meanCost: number;
  totalCost: number;
}

// Wilson score interval for a binomial proportion, 95% confidence.
function wilsonInterval(successes: number, total: number, z = 1.96) {
  if (total === 0) return [0, 0] as const;
  const phat = successes / total;
  const denominator = 1 + (z * z) / total;
  const center = (phat + (z * z) / (2 * total)) / denominator;
  const margin =
    (z * Math.sqrt((phat * (1 - phat)) / total + (z * z) / (4 * total * total))) /
    denominator;
  return [Math.max(0, center - margin), Math.min(1, center + margin)] as const;
}

function standardDeviation(values: number[]) {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function isValidAttempt(attempt: AgentAttempt) {
  if (attempt.status === "harness-error") return false;
  const errorText = (attempt.error || "").toLowerCase();
  return ![
    "run stopped by user",
    "connection error",
    "streaming is required",
    "fetch failed",
    "econnreset",
    "rate_limit",
    "overloaded",
  ].some((pattern) => errorText.includes(pattern));
}

export function summarizeAttempts(attempts: AgentAttempt[]): AttemptStats {
  const valid = attempts.filter(isValidAttempt);
  const solved = valid.filter((attempt) => attempt.passed).length;
  const totalCost = valid.reduce((sum, attempt) => sum + attempt.costUsd, 0);
  const latencies = valid.map((attempt) => attempt.latencyMs);
  const outputTokens = valid.map((attempt) => attempt.outputTokens);
  const [low, high] = wilsonInterval(solved, valid.length);
  const perTask = new Map<string, { total: number; solved: number }>();
  for (const attempt of valid) {
    const entry = perTask.get(attempt.taskId) || { total: 0, solved: 0 };
    entry.total += 1;
    entry.solved += attempt.passed ? 1 : 0;
    perTask.set(attempt.taskId, entry);
  }
  const taskRates = [...perTask.values()].map((entry) => entry.solved / entry.total);
  const meanRate = taskRates.length
    ? taskRates.reduce((sum, rate) => sum + rate, 0) / taskRates.length
    : 0;
  const consistency = taskRates.length
    ? 1 - Math.sqrt(
        taskRates.reduce((sum, rate) => sum + (rate - meanRate) ** 2, 0) /
          taskRates.length,
      )
    : 0;

  return {
    attempts: valid.length,
    solved,
    successRate: valid.length ? solved / valid.length : 0,
    successRateLow: low,
    successRateHigh: high,
    meanCost: valid.length ? totalCost / valid.length : 0,
    totalCost,
    costPerSuccess: solved ? totalCost / solved : null,
    meanLatencyMs: latencies.length
      ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length
      : 0,
    latencyStdDevMs: standardDeviation(latencies),
    meanOutputTokens: outputTokens.length
      ? outputTokens.reduce((sum, value) => sum + value, 0) / outputTokens.length
      : 0,
    consistency: Math.max(0, Math.min(1, consistency)),
  };
}

export function summarizeByTaskAndModel(
  attempts: AgentAttempt[],
): TaskModelStats[] {
  const groups = new Map<string, AgentAttempt[]>();
  for (const attempt of attempts.filter(isValidAttempt)) {
    const key = `${attempt.taskId}:${attempt.modelKey}`;
    const group = groups.get(key) || [];
    group.push(attempt);
    groups.set(key, group);
  }
  return [...groups.entries()].map(([key, group]) => {
    const [taskId, modelKey] = key.split(":");
    const totalCost = group.reduce((sum, attempt) => sum + attempt.costUsd, 0);
    return {
      taskId,
      modelKey,
      attempts: group.length,
      solved: group.filter((attempt) => attempt.passed).length,
      successRate: group.length
        ? group.filter((attempt) => attempt.passed).length / group.length
        : 0,
      meanLatencyMs:
        group.reduce((sum, attempt) => sum + attempt.latencyMs, 0) / group.length,
      meanCost: totalCost / group.length,
      totalCost,
    };
  });
}

export function summarizeRun(run: AgentRun, modelKey: string) {
  return summarizeAttempts(
    run.attempts.filter((attempt) => attempt.modelKey === modelKey),
  );
}
