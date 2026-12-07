import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { AgentExecutor } from "./types";

const CALIBRATION_FILE = path.join(process.cwd(), "data", "task-calibration.json");

export interface CalibrationRecord {
  taskId: string;
  title: string;
  calibrated: boolean;
  reference: {
    passed: boolean;
    testsPassed: number;
    testsTotal: number;
  };
  baseline: {
    passed: boolean;
    testsPassed: number;
    testsTotal: number;
  };
  validatedAt: string;
  executor: AgentExecutor;
}

export async function getCalibrations(): Promise<CalibrationRecord[]> {
  try {
    return JSON.parse(await readFile(CALIBRATION_FILE, "utf8")) as CalibrationRecord[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

export async function saveCalibrations(records: CalibrationRecord[]) {
  await mkdir(path.dirname(CALIBRATION_FILE), { recursive: true });
  const temporary = `${CALIBRATION_FILE}.tmp`;
  await writeFile(temporary, JSON.stringify(records, null, 2));
  const { rename } = await import("node:fs/promises");
  await rename(temporary, CALIBRATION_FILE);
}
