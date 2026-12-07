import { NextResponse } from "next/server";
import { isAgentRunActive, stopAgentRun } from "@/lib/agent/active";
import { consolidateRuns, runAgentBenchmark } from "@/lib/agent/runner";
import { deleteAgentRun, getAgentRuns, saveAgentRun } from "@/lib/agent/store";
import type { AgentRunRequest } from "@/lib/agent/types";
import { agentWorkspacePath } from "@/lib/agent/store";
import { readFile } from "node:fs/promises";

export const dynamic = "force-dynamic";
export const maxDuration = 1800;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const runId = url.searchParams.get("file");
  const taskId = url.searchParams.get("task");
  const filePath = url.searchParams.get("path");
  if (runId && taskId && filePath) {
    const workspace = agentWorkspacePath(runId, taskId);
    const { safeResolve } = await import("@/lib/agent/workspace");
    const target = safeResolve(workspace, filePath);
    const content = await readFile(target, "utf8");
    return NextResponse.json({ content: content.slice(0, 200_000) });
  }
  const includeArchived = url.searchParams.get("includeArchived") === "1";
  const runs = await getAgentRuns();
  for (const run of runs) {
    if (run.status === "running" && !isAgentRunActive(run.id)) {
      run.status = "failed";
    }
    for (const attempt of run.attempts) {
      const errorText = (attempt.error || "").toLowerCase();
      if (
        errorText.includes("connection error") ||
        errorText.includes("streaming is required")
      ) {
        attempt.status = "harness-error";
      }
    }
  }
  return NextResponse.json(
    includeArchived ? runs : runs.filter((run) => !run.archived),
  );
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as AgentRunRequest & {
      action?: string;
      sourceRunId?: string;
      extraRepetitions?: number;
    };
    if (body.action === "repeat") {
      const runs = await getAgentRuns();
      const source = runs.find((run) => run.id === body.sourceRunId);
      if (!source) {
        return NextResponse.json({ error: "Source run not found" }, { status: 404 });
      }
      const run = await runAgentBenchmark({
        name: body.name || `${source.name} · repetitions`,
        models: source.models,
        taskIds: source.taskIds,
        repetitions: Math.min(Math.max(body.extraRepetitions || 2, 1), 10),
      });
      return NextResponse.json(run);
    }
    const run = await runAgentBenchmark(body);
    return NextResponse.json(run);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Agent benchmark failed" },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      action?: string;
      runId?: string;
      archived?: boolean;
    };
    if (!body.runId) return NextResponse.json({ error: "runId is required" }, { status: 400 });
    if (body.action === "stop") {
      return NextResponse.json({ stopped: stopAgentRun(body.runId) });
    }
    if (body.action === "archive") {
      const runs = await getAgentRuns();
      const run = runs.find((item) => item.id === body.runId);
      if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });
      run.archived = body.archived !== false;
      await saveAgentRun(run);
      return NextResponse.json({ archived: run.archived });
    }
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to update run" },
      { status: 400 },
    );
  }
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as { sourceRunIds?: string[]; name?: string };
    if (!body.sourceRunIds?.length) {
      return NextResponse.json({ error: "sourceRunIds are required" }, { status: 400 });
    }
    return NextResponse.json(
      await consolidateRuns({
        sourceRunIds: body.sourceRunIds,
        name: body.name || "Consolidated baseline",
      }),
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to consolidate runs" },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Run ID is required" }, { status: 400 });
  stopAgentRun(id);
  await deleteAgentRun(id);
  return NextResponse.json({ ok: true });
}
