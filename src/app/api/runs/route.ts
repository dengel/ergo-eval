import { NextResponse } from "next/server";
import { calculateCost, getModel, getPublicModels } from "@/lib/models";
import { complete } from "@/lib/providers";
import { scoreTask } from "@/lib/scoring";
import { deleteRun, getRuns, saveRun } from "@/lib/store";
import { getTask } from "@/lib/tasks";
import type {
  EvalRun,
  ModelKey,
  RunRequest,
  TaskResult,
} from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  return NextResponse.json(await getRuns());
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Run ID is required" }, { status: 400 });
  await deleteRun(id);
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  const input = (await request.json()) as RunRequest;
  const models = [...new Set(input.models || [])];
  const taskIds = [...new Set(input.taskIds || [])];
  if (!models.length || !taskIds.length) {
    return NextResponse.json(
      { error: "Select at least one model and one task" },
      { status: 400 },
    );
  }
  if (models.some((key) => !getModel(key))) {
    return NextResponse.json({ error: "Unknown model selected" }, { status: 400 });
  }
  if (taskIds.some((id) => !getTask(id))) {
    return NextResponse.json({ error: "Unknown task selected" }, { status: 400 });
  }

  if (input.mode === "demo") {
    const { createDemoRun } = await import("@/lib/demo");
    const run = createDemoRun({ ...input, models, taskIds });
    await saveRun(run);
    return NextResponse.json(run);
  }

  const configured = getPublicModels();
  const missing = models.filter(
    (key) => !configured.find((model) => model.key === key)?.configured,
  );
  if (missing.length) {
    return NextResponse.json(
      {
        error: `Missing provider credentials for: ${missing
          .map((key) => getModel(key)?.name)
          .join(", ")}. Use demo mode or configure .env.local.`,
      },
      { status: 400 },
    );
  }

  const maxTokens = Math.min(Math.max(input.maxTokens || 4096, 64), 32_000);
  const run: EvalRun = {
    id: `run-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 8)}`,
    name: input.name?.trim() || `Live eval · ${new Date().toLocaleString()}`,
    createdAt: new Date().toISOString(),
    isDemo: false,
    models,
    taskIds,
    results: [],
  };

  async function evaluate(modelKey: ModelKey, taskId: string): Promise<TaskResult> {
    const task = getTask(taskId)!;
    const model = getModel(modelKey)!;
    const startedAt = performance.now();
    try {
      const completion = await complete(modelKey, task, maxTokens);
      const latencyMs = Math.round(performance.now() - startedAt);
      return {
        taskId,
        modelKey,
        ...completion,
        ...scoreTask(task, completion.output),
        latencyMs,
        costUsd: calculateCost(
          model,
          completion.inputTokens,
          completion.outputTokens,
        ),
        status: "success",
      };
    } catch (error) {
      return {
        taskId,
        modelKey,
        output: "",
        score: 0,
        passed: false,
        latencyMs: Math.round(performance.now() - startedAt),
        inputTokens: 0,
        outputTokens: 0,
        costUsd: 0,
        status: "error",
        error: error instanceof Error ? error.message : "Unknown provider error",
      };
    }
  }

  const jobs = taskIds.flatMap((taskId) =>
    models.map((modelKey) => ({ taskId, modelKey })),
  );
  let cursor = 0;
  const workers = Array.from({ length: Math.min(3, jobs.length) }, async () => {
    while (cursor < jobs.length) {
      const job = jobs[cursor++];
      run.results.push(await evaluate(job.modelKey, job.taskId));
    }
  });
  await Promise.all(workers);
  run.results.sort(
    (a, b) =>
      taskIds.indexOf(a.taskId) - taskIds.indexOf(b.taskId) ||
      models.indexOf(a.modelKey) - models.indexOf(b.modelKey),
  );
  await saveRun(run);
  return NextResponse.json(run);
}