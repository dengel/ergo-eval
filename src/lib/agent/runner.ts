import { cp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { calculateCost, getModel, getPublicModels } from "../models";
import type { ModelKey } from "../types";
import { createAgentSession, getAgentSettings } from "./sessions";
import { parseNodeTapResults, summarizeCommand } from "./results";
import { saveAgentRun, getAgentRuns } from "./store";
import { getAgentTask, getAgentTaskRoot } from "./tasks";
import type {
  AgentAttempt,
  AgentExecutor,
  AgentRun,
  AgentRunRequest,
  AgentAttemptStatus,
  ToolTraceEntry,
} from "./types";
import {
  dockerAvailable,
  listWorkspaceFiles,
  prepareWorkspace,
  readWorkspaceFile,
  runDockerCommand,
  runLocalCommand,
  writeWorkspaceFile,
} from "./workspace";
import { finishAgentRun, registerAgentRun } from "./active";

export interface RunnerOptions {
  executor?: AgentExecutor;
  allowUnsafeLocal?: boolean;
}

const HARNESS_ERROR_PATTERNS = [
  "streaming is required",
  "connection error",
  "fetch failed",
  "network",
  "timeout",
  "timed out",
  "econnreset",
  "econnrefused",
  "etimedout",
  "enotfound",
  "socket hang up",
  "rate_limit",
  "overloaded",
  "too many requests",
  "service unavailable",
  "bad gateway",
  "gateway timeout",
  "docker is not running",
];

function classifyHarnessError(error: unknown) {
  const text = (error instanceof Error ? error.message : String(error)).toLowerCase();
  return HARNESS_ERROR_PATTERNS.some((pattern) => text.includes(pattern));
}

function slug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

export async function runAgentBenchmark(
  request: AgentRunRequest,
  options: RunnerOptions = {},
): Promise<AgentRun> {
  const models = [...new Set(request.models)];
  const taskIds = [...new Set(request.taskIds)];
  const repetitions = Math.min(Math.max(request.repetitions || 1, 1), 10);
  if (!models.length || !taskIds.length) throw new Error("Select models and tasks");
  for (const taskId of taskIds) {
    if (!(await getAgentTask(taskId))) throw new Error(`Unknown task: ${taskId}`);
  }

  const configured = getPublicModels();
  const missing = models.filter(
    (key) => !configured.find((model) => model.key === key)?.configured,
  );
  if (missing.length) {
    throw new Error(
      `Missing credentials for: ${missing.map((key) => getModel(key)?.name).join(", ")}`,
    );
  }

  const executor = options.executor || ("docker" as AgentExecutor);
  if (executor === "local-unsafe" && !options.allowUnsafeLocal) {
    throw new Error("Unsafe local execution was not explicitly enabled");
  }
  if (executor === "docker" && !(await dockerAvailable())) {
    throw new Error(
      "Docker is not running. Start Docker Desktop or another Docker daemon before running agent benchmarks.",
    );
  }

  const run: AgentRun = {
    id: `agent-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`,
    name: request.name?.trim() || `Agent benchmark · ${new Date().toLocaleString()}`,
    createdAt: new Date().toISOString(),
    status: "running",
    executor,
    models,
    taskIds,
    repetitions,
    attempts: [],
  };
  await saveAgentRun(run);
  const controller = registerAgentRun(run.id);

  const jobs: { modelKey: ModelKey; taskId: string; repetition: number }[] = [];
  for (let repetition = 0; repetition < repetitions; repetition += 1) {
    for (const taskId of taskIds) {
      for (const modelKey of models) jobs.push({ modelKey, taskId, repetition });
    }
  }

  let cursor = 0;
  const concurrency = Math.min(
    jobs.length,
    Math.max(1, Math.min(Number(process.env.EVAL_CONCURRENCY) || 3, 6)),
  );
  let saveQueue = Promise.resolve();
  const persist = () => {
    saveQueue = saveQueue.then(() => saveAgentRun(run));
    return saveQueue;
  };

  try {
    const workers = Array.from({ length: concurrency }, async () => {
      while (cursor < jobs.length) {
        if (controller.signal.aborted) return;
        const job = jobs[cursor++];
        const attempt = await runAttempt(
          run,
          job.modelKey,
          job.taskId,
          job.repetition,
          executor,
          controller.signal,
        );
        run.attempts.push(attempt);
        await persist();
      }
    });
    await Promise.all(workers);
    run.status = controller.signal.aborted ? "failed" : "completed";
  } catch (error) {
    run.status = "failed";
    if (!controller.signal.aborted) throw error;
  } finally {
    if (controller.signal.aborted) run.status = "failed";
    finishAgentRun(run.id);
    await saveAgentRun(run);
  }

  return run;
}

async function runAttempt(
  run: AgentRun,
  modelKey: ModelKey,
  taskId: string,
  repetition: number,
  executor: AgentExecutor,
  signal: AbortSignal,
): Promise<AgentAttempt> {
  const task = (await getAgentTask(taskId))!;
  const model = getModel(modelKey)!;
  const attemptId = `${modelKey}-${taskId}-${repetition + 1}-${crypto.randomUUID().slice(0, 8)}`;
  const startedAt = performance.now();
  const { runRoot, workspace } = await prepareWorkspace(
    taskId,
    getAgentTaskRoot(taskId),
    `${run.id}-${attemptId}`,
  );
  const attempt: AgentAttempt = {
    id: attemptId,
    taskId,
    modelKey,
    status: "running",
    startedAt: new Date().toISOString(),
    executor,
    workspacePath: workspace,
    steps: 0,
    toolCalls: 0,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    latencyMs: 0,
    passed: false,
    testsPassed: 0,
    testsFailed: 0,
    testsTotal: 0,
    trace: [],
  };

  const deadline = Date.now() + task.timeLimitSeconds * 1000;
  const runCommand = async (command: string, timeoutSeconds = 120) => {
    const timeoutMs = Math.max(
      1_000,
      Math.min(timeoutSeconds * 1000, Math.max(1_000, deadline - Date.now())),
    );
    return executor === "docker"
      ? runDockerCommand(workspace, command, timeoutMs)
      : runLocalCommand(workspace, command, timeoutMs);
  };

  try {
    const session = createAgentSession(modelKey, task);
    let pendingInput: Parameters<typeof session.runTurn>[0] = {};
    let continuations = 0;

    for (let step = 1; step <= task.maxSteps; step += 1) {
      if (signal.aborted) throw new Error("Run stopped by user");
      if (Date.now() >= deadline) throw new Error("Task time limit reached");
      attempt.steps = step;
      const turn = await session.runTurn({ ...pendingInput, signal });
      attempt.inputTokens += turn.inputTokens;
      attempt.outputTokens += turn.outputTokens;
      attempt.costUsd = calculateCost(model, attempt.inputTokens, attempt.outputTokens);
      attempt.finalMessage = turn.text || attempt.finalMessage;

      if (!turn.toolCalls.length) {
        const truncated = [
          "max_tokens",
          "length",
          "incomplete",
          "model_context_window_exceeded",
        ].includes(turn.stopReason);
        if (truncated && continuations < 2) {
          continuations += 1;
          pendingInput = {
            userInput:
              "Continue from exactly where you stopped. If your previous response was truncated, complete it now, then use the tools to finish the task.",
          };
          continue;
        }
        break;
      }
      continuations = 0;
      const toolResults = [];
      for (const call of turn.toolCalls) {
        const toolStartedAt = performance.now();
        let output = "";
        let isError = false;
        try {
          if (call.name === "list_files") {
            output = JSON.stringify(await listWorkspaceFiles(workspace), null, 2);
          } else if (call.name === "read_file") {
            output = await readWorkspaceFile(workspace, String(call.input.path || ""));
          } else if (call.name === "write_file") {
            const relativePath = String(call.input.path || "");
            const content = String(call.input.content ?? "");
            await writeWorkspaceFile(workspace, relativePath, content);
            output = `Wrote ${relativePath} (${Buffer.byteLength(content)} bytes)`;
          } else if (call.name === "run_command") {
            const command = String(call.input.command || "");
            if (!command.trim()) throw new Error("Command is required");
            if (command.length > 10_000) throw new Error("Command is too long");
            const timeoutSeconds = Math.min(
              Math.max(Number(call.input.timeoutSeconds) || 120, 1),
              300,
            );
            output = summarizeCommand(await runCommand(command, timeoutSeconds));
          } else {
            throw new Error(`Unknown tool: ${call.name}`);
          }
        } catch (error) {
          isError = true;
          output = error instanceof Error ? error.message : "Unknown tool error";
        }

        const trace: ToolTraceEntry = {
          step,
          tool: call.name,
          input: call.input,
          output: output.slice(-40_000),
          durationMs: Math.round(performance.now() - toolStartedAt),
          isError,
        };
        attempt.trace.push(trace);
        attempt.toolCalls += 1;
        toolResults.push({ callId: call.id, output: trace.output, isError });
      }
      pendingInput = { toolResults };
    }

    attempt.finalMessage = [
      attempt.finalMessage || "Agent stopped without a final summary.",
      `\n[Harness settings: ${getAgentSettings(modelKey)}]`,
    ].join("\n");
  } catch (error) {
    attempt.error = error instanceof Error ? error.message : "Unknown agent error";
    attempt.status = classifyHarnessError(error) ? "harness-error" : "failed";
  }

  try {
    const taskRoot = getAgentTaskRoot(taskId);
    const hiddenDir = path.join(taskRoot, "hidden");
    const hiddenWorkspaceDir = path.join(workspace, "hidden-tests");
    const gradeCommand = task.testCommand;
    const pristineTests = path.join(taskRoot, "workspace", "test");
    await cp(pristineTests, path.join(workspace, "test"), {
      recursive: true,
      force: true,
    });
    await rm(hiddenWorkspaceDir, { recursive: true, force: true });
    await cp(hiddenDir, hiddenWorkspaceDir, { recursive: true });
    if ((await readdir(hiddenWorkspaceDir)).length === 0) {
      throw new Error("No hidden tests were staged for grading");
    }
    let grade;
    try {
      grade = executor === "docker"
        ? await runDockerCommand(workspace, gradeCommand, 120_000)
        : await runLocalCommand(workspace, gradeCommand, 120_000);
    } finally {
      await rm(hiddenWorkspaceDir, { recursive: true, force: true });
    }
    attempt.testOutput = summarizeCommand(grade);
    const parsed = parseNodeTapResults(`${grade.stdout}\n${grade.stderr}`);
    attempt.testsTotal = parsed.testsTotal;
    attempt.testsPassed = parsed.testsPassed;
    attempt.testsFailed = parsed.testsFailed;
    attempt.passed = grade.exitCode === 0 && parsed.passed;
    if (!attempt.passed && !attempt.error) {
      attempt.error = `Tests did not all pass (${attempt.testsPassed}/${attempt.testsTotal})`;
    }
    if (attempt.status === "running") attempt.status = "completed";
  } catch (error) {
    attempt.status = "failed";
    attempt.error = error instanceof Error ? error.message : "Grading failed";
  }

  attempt.latencyMs = Math.round(performance.now() - startedAt);
  attempt.completedAt = new Date().toISOString();
  attempt.costUsd = calculateCost(model, attempt.inputTokens, attempt.outputTokens);
  try {
    await writeFile(
      path.join(runRoot, "attempt.json"),
      JSON.stringify(attempt, null, 2),
      "utf8",
    );
  } catch {}
  return attempt;
}

export async function consolidateRuns(options: {
  sourceRunIds: string[];
  name: string;
}) {
  const runs = await getAgentRuns();
  const selected = runs.filter((run) => options.sourceRunIds.includes(run.id));
  if (!selected.length) throw new Error("No source runs found");

  const attempts: AgentAttempt[] = [];
  const seen = new Set<string>();
  for (const run of selected) {
    for (const attempt of run.attempts) {
      if (seen.has(attempt.id)) continue;
      seen.add(attempt.id);
      const errorText = (attempt.error || "").toLowerCase();
      if (
        attempt.status === "harness-error" ||
        [
          "run stopped by user",
          "connection error",
          "streaming is required",
          "fetch failed",
          "econnreset",
          "rate_limit",
          "overloaded",
        ].some((pattern) => errorText.includes(pattern))
      ) {
        continue;
      }
      attempts.push({ ...attempt });
    }
  }

  const taskIds = [...new Set(attempts.map((attempt) => attempt.taskId))].sort();
  const models = [...new Set(attempts.map((attempt) => attempt.modelKey))];
  const repetitions = Math.max(
    1,
    ...models.map((model) =>
      Math.max(
        ...taskIds.map(
          (taskId) =>
            attempts.filter(
              (attempt) => attempt.modelKey === model && attempt.taskId === taskId,
            ).length,
        ),
      ),
    ),
  );

  const consolidated: AgentRun = {
    id: `consolidated-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`,
    name: options.name.trim() || "Consolidated baseline",
    createdAt: new Date().toISOString(),
    status: "completed",
    executor: "docker",
    models,
    taskIds,
    repetitions,
    attempts,
    sourceRunIds: options.sourceRunIds,
    consolidationNote:
      "All valid attempts preserved; harness errors and provider connection failures excluded.",
  };

  for (const run of selected) run.archived = true;
  await saveAgentRun(consolidated);
  return consolidated;
}

export async function validateTask(
  taskId: string,
  executor: AgentExecutor = "local-unsafe",
  variant: "reference" | "baseline" = "reference",
) {
  if (executor === "docker" && !(await dockerAvailable())) {
    throw new Error("Docker is not running");
  }
  const task = await getAgentTask(taskId);
  if (!task) throw new Error("Unknown task");
  const taskRoot = getAgentTaskRoot(taskId);
  const prepared = await prepareWorkspace(
    taskId,
    taskRoot,
    `${variant}-${taskId}-${Date.now().toString(36)}`,
  );
  if (variant === "reference") {
    const solutionDir = path.join(taskRoot, "solution");
    await cp(solutionDir, prepared.workspace, { recursive: true, force: true });
  }
  const hiddenDir = path.join(taskRoot, "hidden");
  const hiddenWorkspaceDir = path.join(prepared.workspace, "hidden-tests");
  await cp(hiddenDir, hiddenWorkspaceDir, { recursive: true });
  if ((await readdir(hiddenWorkspaceDir)).length === 0) {
    throw new Error("No hidden tests were staged for grading");
  }
  let result;
  try {
    result = executor === "docker"
      ? await runDockerCommand(prepared.workspace, task.testCommand, 120_000)
      : await runLocalCommand(prepared.workspace, task.testCommand, 120_000);
  } finally {
    await rm(hiddenWorkspaceDir, { recursive: true, force: true });
  }
  const parsed = parseNodeTapResults(`${result.stdout}\n${result.stderr}`);
  return {
    ...parsed,
    expectedPass: variant === "reference",
    calibrated: variant === "reference" ? parsed.passed : !parsed.passed,
    output: summarizeCommand(result),
    workspace: prepared.workspace,
  };
}

export async function validateTaskReference(
  taskId: string,
  executor: AgentExecutor = "local-unsafe",
) {
  return validateTask(taskId, executor, "reference");
}

export type { AgentAttemptStatus };
