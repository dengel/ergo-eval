import { readFile } from "node:fs/promises";
import path from "node:path";
import type { AgentTaskDefinition } from "./types";

export const AGENT_TASKS_ROOT = path.join(process.cwd(), "evals", "tasks");

export async function getAgentTasks(): Promise<AgentTaskDefinition[]> {
  const { readdir } = await import("node:fs/promises");
  const entries = await readdir(AGENT_TASKS_ROOT, { withFileTypes: true });
  const tasks = await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map(async (entry) => {
        const raw = await readFile(
          path.join(AGENT_TASKS_ROOT, entry.name, "task.json"),
          "utf8",
        );
        return JSON.parse(raw) as AgentTaskDefinition;
      }),
  );
  return tasks.sort((a, b) => a.title.localeCompare(b.title));
}

export async function getAgentTask(id: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) return undefined;
  try {
    const raw = await readFile(path.join(AGENT_TASKS_ROOT, id, "task.json"), "utf8");
    return JSON.parse(raw) as AgentTaskDefinition;
  } catch {
    return undefined;
  }
}

export function getAgentTaskRoot(id: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Invalid task ID");
  return path.join(AGENT_TASKS_ROOT, id);
}
