import { calculateCost, getModel } from "./models";
import { scoreTask } from "./scoring";
import { getTask, TASKS } from "./tasks";
import type { EvalRun, ModelKey, RunRequest, TaskResult } from "./types";

const answers: Record<string, string> = {
  "js-output": "25",
  "sql-exists":
    "SELECT u.email FROM users u WHERE EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id AND o.total > 100);",
  "json-extraction": '{"customer":"Acme Corp","priority":"high","seats":240,"blocked":true}',
  "logic-reasoning": "8002",
  "constrained-summary": "Lower latency and reduced cost enabled additional evaluations within budget.",
  "csv-transform":
    '[{"name":"Ada","role":"engineer","active":true},{"name":"Grace","role":"designer","active":false}]',
  "format-following": "ERGO, GPT, CLAUDE",
  "long-context-retrieval": "VX-7429",
};

const misses: Record<ModelKey, string[]> = {
  ergo: ["constrained-summary", "sql-exists"],
  gpt: ["long-context-retrieval", "sql-exists"],
  claude: ["logic-reasoning", "long-context-retrieval", "sql-exists"],
};

function wrongAnswer(taskId: string) {
  if (taskId === "sql-exists") {
    return "SELECT email FROM users WHERE id IN (SELECT user_id FROM orders WHERE total > 100);";
  }
  if (taskId === "constrained-summary") {
    return "The service improved speed and lowered spending for the team.";
  }
  if (taskId === "logic-reasoning") return "8003";
  if (taskId === "long-context-retrieval") return "I couldn't find the incident identifier.";
  return "Unable to determine";
}

export function createDemoRun(request?: Partial<RunRequest>): EvalRun {
  const models = request?.models?.length ? request.models : (["ergo", "gpt", "claude"] as ModelKey[]);
  const taskIds = request?.taskIds?.length
    ? request.taskIds
    : TASKS.filter((task) => task.id !== "long-context-retrieval").map((task) => task.id);
  const id = `demo-${Date.now().toString(36)}`;
  const results: TaskResult[] = [];

  for (const taskId of taskIds) {
    const task = getTask(taskId);
    if (!task) continue;
    for (const modelKey of models) {
      const model = getModel(modelKey)!;
      const missed = misses[modelKey].includes(taskId);
      const output = missed ? wrongAnswer(taskId) : answers[taskId];
      const scored = scoreTask(task, output);
      const jitter = (task.id.length * 37 + model.key.length * 113 + model.modelId.length) % 450;
      const latencyMs = 700 + jitter + (modelKey === "ergo" ? 240 : modelKey === "gpt" ? 510 : 350);
      const inputTokens = task.estimatedInputTokens + 12;
      const outputTokens = Math.max(4, Math.ceil(output.length / 4));
      results.push({
        taskId,
        modelKey,
        output,
        ...scored,
        latencyMs,
        inputTokens,
        outputTokens,
        costUsd: calculateCost(model, inputTokens, outputTokens),
        status: "success",
      });
    }
  }

  return {
    id,
    name: request?.name?.trim() || "Illustrative model comparison",
    createdAt: new Date().toISOString(),
    isDemo: true,
    models,
    taskIds,
    results,
  };
}