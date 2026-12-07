import { NextResponse } from "next/server";
import { getAgentTasks } from "@/lib/agent/tasks";
import { dockerAvailable } from "@/lib/agent/workspace";

export const dynamic = "force-dynamic";

export async function GET() {
  const tasks = await getAgentTasks();
  return NextResponse.json({
    tasks: tasks.map(({ prompt: _prompt, testCommand: _testCommand, ...task }) => task),
    dockerAvailable: await dockerAvailable(),
  });
}
