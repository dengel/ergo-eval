import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { createDemoRun } from "./demo";
import type { EvalRun } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const RUNS_FILE = path.join(DATA_DIR, "runs.json");

async function writeRuns(runs: EvalRun[]) {
  await mkdir(DATA_DIR, { recursive: true });
  const temporary = `${RUNS_FILE}.tmp`;
  await writeFile(temporary, JSON.stringify(runs, null, 2));
  await rename(temporary, RUNS_FILE);
}

export async function getRuns(): Promise<EvalRun[]> {
  try {
    const runs = JSON.parse(await readFile(RUNS_FILE, "utf8")) as EvalRun[];
    return runs.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const initial = [createDemoRun()];
    initial[0].createdAt = new Date(Date.now() - 86_400_000).toISOString();
    await writeRuns(initial);
    return initial;
  }
}

export async function saveRun(run: EvalRun) {
  const runs = await getRuns();
  await writeRuns([run, ...runs]);
}

export async function deleteRun(id: string) {
  const runs = await getRuns();
  await writeRuns(runs.filter((run) => run.id !== id));
}