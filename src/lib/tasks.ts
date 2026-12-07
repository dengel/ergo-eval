import type { EvalTask, TaskSummary } from "./types";

const records = Array.from({ length: 900 }, (_, index) => {
  const id = `REC-${String(index + 1).padStart(4, "0")}`;
  return `${id} | region=${["us-east", "eu-west", "ap-south"][index % 3]} | status=${index % 7 === 0 ? "review" : "ok"} | checksum=${(index * 7919) % 100003}`;
});
records.splice(
  613,
  0,
  "REC-NEEDLE | region=us-east | status=ok | incident=VX-7429 | owner=platform-reliability",
);

export const TASKS: EvalTask[] = [
  {
    id: "js-output",
    title: "JavaScript execution",
    category: "Coding",
    description: "Trace array reduction and operator precedence without running the code.",
    prompt:
      "What number is logged by this JavaScript? Return only the number, with no explanation.\n\nconst values = [2, 4, 6];\nconst result = values.reduce((total, n) => total + n * 2, 1);\nconsole.log(result);",
    grader: { kind: "exact", expected: "25" },
    estimatedInputTokens: 130,
  },
  {
    id: "sql-exists",
    title: "SQL construction",
    category: "Coding",
    description: "Generate a correlated EXISTS query with the requested columns and filter.",
    prompt:
      "Given users(id, email) and orders(id, user_id, total), return only a PostgreSQL query that selects the emails of users having at least one order with total greater than 100. Use EXISTS. Do not use a JOIN.",
    grader: {
      kind: "checks",
      checks: [
        { label: "Selects email", pattern: "select[\\s\\S]*email" },
        { label: "Uses EXISTS", pattern: "\\bexists\\b" },
        { label: "Filters total > 100", pattern: "total\\s*>\\s*100" },
        { label: "Avoids JOIN", pattern: "^(?!.*\\bjoin\\b)" },
      ],
    },
    estimatedInputTokens: 150,
  },
  {
    id: "json-extraction",
    title: "Support ticket extraction",
    category: "Extraction",
    description: "Convert an unstructured support message into an exact JSON schema.",
    prompt:
      'Extract the ticket into JSON with exactly these keys: "customer" (string), "priority" ("low", "medium", or "high"), "seats" (number), and "blocked" (boolean). Return only valid JSON.\n\nMessage: "Acme Corp here. We have 240 seats and cannot access the admin console at all, so this is urgent. Please escalate immediately."',
    grader: {
      kind: "json",
      expected: { customer: "Acme Corp", priority: "high", seats: 240, blocked: true },
    },
    estimatedInputTokens: 180,
  },
  {
    id: "logic-reasoning",
    title: "Constraint reasoning",
    category: "Reasoning",
    description: "Solve a small constraint problem and return only the requested value.",
    prompt:
      "Three services A, B, and C run on ports 8001, 8002, and 8003 in some order. A is not on 8001. B is on a lower-numbered port than C. A is on a lower-numbered port than B. Return only the port number used by B.",
    grader: { kind: "exact", expected: "8002" },
    estimatedInputTokens: 150,
  },
  {
    id: "constrained-summary",
    title: "Constrained summarization",
    category: "Instruction following",
    description: "Summarize a passage in exactly twelve words while retaining both key ideas.",
    prompt:
      'Summarize the following in exactly 12 words. Include both the word "latency" and the word "cost". Return only the summary, with no heading.\n\nPassage: "The new inference service reduced response latency by 38 percent. Its smaller active parameter count also lowered serving cost, allowing the team to run more agent evaluations within the same budget."',
    grader: {
      kind: "word-count",
      count: 12,
      required: ["latency", "cost"],
    },
    estimatedInputTokens: 190,
  },
  {
    id: "csv-transform",
    title: "Structured transformation",
    category: "Extraction",
    description: "Transform CSV into typed JSON with an exact ordering and schema.",
    prompt:
      'Convert this CSV to a JSON array. Each object must have exactly the keys "name" (string), "role" (lowercase string), and "active" (boolean), in the original row order. Return only JSON.\n\nname,role,active\nAda,ENGINEER,true\nGrace,DESIGNER,false',
    grader: {
      kind: "json",
      expected: [
        { name: "Ada", role: "engineer", active: true },
        { name: "Grace", role: "designer", active: false },
      ],
    },
    estimatedInputTokens: 190,
  },
  {
    id: "format-following",
    title: "Exact formatting",
    category: "Instruction following",
    description: "Follow multiple simultaneous formatting constraints with no extra text.",
    prompt:
      "Return the words Ergo, GPT, and Claude as a single uppercase comma-separated list. Put one space after each comma. Do not add punctuation or a code fence.",
    grader: { kind: "exact", expected: "ERGO, GPT, CLAUDE" },
    estimatedInputTokens: 100,
  },
  {
    id: "long-context-retrieval",
    title: "Long-context retrieval",
    category: "Reasoning",
    description: "Find one incident identifier embedded in roughly 20K tokens of operational records.",
    prompt: `Find the incident identifier associated with REC-NEEDLE in the records below. Return only the incident identifier (for example, AB-1234).\n\n${records.join("\n")}`,
    grader: { kind: "exact", expected: "VX-7429" },
    estimatedInputTokens: 20500,
  },
];

export function getTask(id: string) {
  return TASKS.find((task) => task.id === id);
}

export function getTaskSummaries(): TaskSummary[] {
  return TASKS.map(({ prompt: _prompt, grader: _grader, ...task }) => task);
}