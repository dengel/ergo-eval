import { NextResponse } from "next/server";
import { saveCalibrations, type CalibrationRecord } from "@/lib/agent/calibration";
import { validateTask } from "@/lib/agent/runner";
import { getAgentTasks } from "@/lib/agent/tasks";
import { dockerAvailable } from "@/lib/agent/workspace";

export const dynamic = "force-dynamic";
export const maxDuration = 1800;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      taskId?: string;
      variant?: "reference" | "baseline";
      suite?: boolean;
    };
    const executor = (await dockerAvailable()) ? "docker" : "local-unsafe";
    const variant = body.variant || "reference";

    if (body.suite) {
      const tasks = await getAgentTasks();
      const results = [];
      const records: CalibrationRecord[] = [];
      for (const task of tasks) {
        const reference = await validateTask(task.id, executor, "reference");
        const baseline = await validateTask(task.id, executor, "baseline");
        const result = {
          taskId: task.id,
          title: task.title,
          reference,
          baseline,
          calibrated: reference.calibrated && baseline.calibrated,
        };
        results.push(result);
        records.push({
          taskId: task.id,
          title: task.title,
          calibrated: result.calibrated,
          reference: {
            passed: reference.passed,
            testsPassed: reference.testsPassed,
            testsTotal: reference.testsTotal,
          },
          baseline: {
            passed: baseline.passed,
            testsPassed: baseline.testsPassed,
            testsTotal: baseline.testsTotal,
          },
          validatedAt: new Date().toISOString(),
          executor,
        });
      }
      await saveCalibrations(records);
      return NextResponse.json({
        results,
        calibrated: results.every((result) => result.calibrated),
      });
    }

    if (!body.taskId) {
      return NextResponse.json({ error: "taskId or suite is required" }, { status: 400 });
    }
    return NextResponse.json(await validateTask(body.taskId, executor, variant));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Reference validation failed" },
      { status: 400 },
    );
  }
}
