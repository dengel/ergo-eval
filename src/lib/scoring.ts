import type { EvalTask } from "./types";

function stripFence(value: string) {
  return value
    .trim()
    .replace(/^```(?:json|sql|javascript|js)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
}

function parseJson(value: string): unknown {
  const cleaned = stripFence(value);
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.search(/[\[{]/);
    if (start < 0) throw new Error("No JSON found");
    const opening = cleaned[start];
    const closing = opening === "[" ? "]" : "}";
    const end = cleaned.lastIndexOf(closing);
    if (end < start) throw new Error("Incomplete JSON");
    return JSON.parse(cleaned.slice(start, end + 1));
  }
}

export function scoreTask(task: EvalTask, output: string) {
  if (!output.trim()) return { score: 0, passed: false };

  if (task.grader.kind === "exact") {
    const actual = stripFence(output).replace(/[.\s]+$/, "");
    const expected = task.grader.expected.replace(/[.\s]+$/, "");
    const passed = actual === expected;
    return { score: passed ? 100 : 0, passed };
  }

  if (task.grader.kind === "json") {
    try {
      const passed =
        JSON.stringify(parseJson(output)) === JSON.stringify(task.grader.expected);
      return { score: passed ? 100 : 0, passed };
    } catch {
      return { score: 0, passed: false };
    }
  }

  if (task.grader.kind === "checks") {
    const cleaned = stripFence(output);
    const matched = task.grader.checks.filter((check) =>
      new RegExp(check.pattern, "i").test(cleaned),
    ).length;
    const score = Math.round((matched / task.grader.checks.length) * 100);
    return { score, passed: score === 100 };
  }

  const words = stripFence(output).split(/\s+/).filter(Boolean);
  const normalized = words.map((word) => word.toLowerCase().replace(/[^a-z]/g, ""));
  const required = task.grader.required.every((word) => normalized.includes(word));
  const correctCount = words.length === task.grader.count;
  const score =
    (correctCount ? 50 : Math.max(0, 50 - Math.abs(words.length - task.grader.count) * 10)) +
    (required ? 50 : 0);
  return { score, passed: correctCount && required };
}