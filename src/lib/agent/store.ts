import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { AGENT_ROOT } from "./workspace";
import type { AgentRun } from "./types";

const RUNS_FILE = path.join(process.cwd(), "data", "agent-runs.json");

async function writeRuns(runs: AgentRun[]) {
  await mkdir(path.dirname(RUNS_FILE), { recursive: true });
  const temporary = `${RUNS_FILE}.tmp`;
  await writeFile(temporary, JSON.stringify(runs, null, 2));
  await rename(temporary, RUNS_FILE);
}

export async function getAgentRuns(): Promise<AgentRun[]> {
  try {
    const runs = JSON.parse(await readFile(RUNS_FILE, "utf8")) as AgentRun[];
    return runs.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function saveAgentRun(run: AgentRun) {
  const runs = await getAgentRuns();
  const index = runs.findIndex((item) => item.id === run.id);
  if (index >= 0) runs[index] = run;
  else runs.unshift(run);
  await writeRuns(runs);
}

export async function deleteAgentRun(id: string) {
  const runs = await getAgentRuns();
  await writeRuns(runs.filter((run) => run.id !== id));
}

export function agentWorkspacePath(runId: string, taskId: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(runId) || !/^[a-zA-Z0-9_-]+$/.test(taskId)) {
    throw new Error("Invalid run or task ID");
  }
  return path.join(AGENT_ROOT, runId, taskId, "workspace");
}
