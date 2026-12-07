"use client";

import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Container,
  FlaskConical,
  LoaderCircle,
  Play,
  RefreshCw,
  ShieldCheck,
  TerminalSquare,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatCost, formatDate, formatLatency, formatNumber } from "@/lib/format";
import type { AgentAttempt, AgentRun } from "@/lib/agent/types";
import { summarizeAttempts, summarizeByTaskAndModel } from "@/lib/agent/stats";
import type { PublicModel, ModelKey } from "@/lib/types";

type AgentTaskSummary = {
  id: string;
  title: string;
  category: string;
  difficulty: "Easy" | "Medium" | "Hard";
  description: string;
  timeLimitSeconds: number;
  maxSteps: number;
  maxOutputTokensPerTurn: number;
};

interface AgentDashboardProps {
  initialTasks: AgentTaskSummary[];
  initialRuns: AgentRun[];
  models: PublicModel[];
  dockerAvailable: boolean;
}

function average(values: number[]) {
  return values.length
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : 0;
}

export function AgentDashboard({
  initialTasks,
  initialRuns,
  models,
  dockerAvailable,
}: AgentDashboardProps) {
  const [runs, setRuns] = useState(initialRuns);
  const [selectedModels, setSelectedModels] = useState<ModelKey[]>(
    models.map((model) => model.key),
  );
  const [selectedTasks, setSelectedTasks] = useState<string[]>(
    initialTasks.map((task) => task.id),
  );
  const [repetitions, setRepetitions] = useState(1);
  const [name, setName] = useState("");
  const [running, setRunning] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validation, setValidation] = useState<{
    calibrated?: boolean;
    results?: {
      taskId: string;
      title: string;
      calibrated: boolean;
      reference: { passed: boolean; testsPassed: number; testsTotal: number };
      baseline: { passed: boolean; testsPassed: number; testsTotal: number };
    }[];
    error?: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [selectedAttempt, setSelectedAttempt] = useState<AgentAttempt | null>(null);

  const modelMap = useMemo(
    () =>
      Object.fromEntries(models.map((model) => [model.key, model])) as Record<
        ModelKey,
        PublicModel
      >,
    [models],
  );
  const taskMap = useMemo(
    () =>
      Object.fromEntries(initialTasks.map((task) => [task.id, task])) as Record<
        string,
        AgentTaskSummary
      >,
    [initialTasks],
  );

  const latestRun = runs[0];
  const attempts = latestRun?.attempts || [];
  const validAttempts = attempts.filter((attempt) => attempt.status !== "harness-error");
  const successful = validAttempts.filter((attempt) => attempt.passed);
  const totalCost = validAttempts.reduce((sum, attempt) => sum + attempt.costUsd, 0);
  const allAttempts = runs.flatMap((run) => run.attempts);
  const modelSummaries = models.map(({ key }) => {
    const stats = summarizeAttempts(
      allAttempts.filter((attempt) => attempt.modelKey === key),
    );
    return {
      key,
      model: modelMap[key],
      solved: stats.solved,
      attempts: stats.attempts,
      cost: stats.totalCost,
      costPerSuccess: stats.costPerSuccess,
      avgLatency: stats.meanLatencyMs,
      successRate: stats.successRate,
      successRateLow: stats.successRateLow,
      successRateHigh: stats.successRateHigh,
      consistency: stats.consistency,
      latencyStdDevMs: stats.latencyStdDevMs,
      meanOutputTokens: stats.meanOutputTokens,
    };
  });
  const taskModelStats = summarizeByTaskAndModel(latestRun?.attempts || []);
  const latestTaskIds = latestRun?.taskIds || [];
  const latestModels = latestRun?.models || [];

  function toggleModel(key: ModelKey) {
    setSelectedModels((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key],
    );
  }

  function toggleTask(id: string) {
    setSelectedTasks((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  async function refreshRuns() {
    const response = await fetch("/api/agent/runs", { cache: "no-store" });
    const nextRuns = (await response.json()) as AgentRun[];
    setRuns(nextRuns);
  }

  async function validateReference() {
    setValidating(true);
    setValidation(null);
    setError("");
    try {
      const response = await fetch("/api/agent/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suite: true }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Validation failed");
      setValidation(body);
    } catch (caught) {
      setValidation({
        error: caught instanceof Error ? caught.message : "Validation failed",
      });
    } finally {
      setValidating(false);
    }
  }

  async function startRun() {
    setRunning(true);
    setError("");
    try {
      const response = await fetch("/api/agent/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          models: selectedModels,
          taskIds: selectedTasks,
          repetitions,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Agent benchmark failed");
      await refreshRuns();
      setName("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Agent benchmark failed");
      await refreshRuns();
    } finally {
      setRunning(false);
    }
  }

  async function stopRun(id: string) {
    await fetch("/api/agent/runs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "stop", runId: id }),
    });
    await refreshRuns();
  }

  async function removeRun(id: string) {
    await fetch(`/api/agent/runs?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    setRuns((current) => current.filter((run) => run.id !== id));
  }

  async function archiveRun(id: string) {
    await fetch("/api/agent/runs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "archive", runId: id, archived: true }),
    });
    await refreshRuns();
  }

  async function repeatRun(sourceRunId: string, count: number) {
    setRunning(true);
    setError("");
    try {
      const response = await fetch("/api/agent/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "repeat", sourceRunId, extraRepetitions: count }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Repetition run failed");
      await refreshRuns();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Repetition run failed");
      await refreshRuns();
    } finally {
      setRunning(false);
    }
  }

  const attemptsPlanned =
    selectedModels.length * selectedTasks.length * Math.max(1, repetitions);

  return (
    <div className="agent-shell">
      <header className="agent-nav">
        <Link href="/agent" className="agent-brand">
          <span className="brand-mark"><TerminalSquare size={17} /></span>
          Ergo Agent Eval
        </Link>
        <nav className="agent-nav-links">
          <Link href="/">Quick evals</Link>
          <Link href="/agent" className="active">Agent benchmarks</Link>
        </nav>
      </header>

      <main className="agent-content">
        <div className="page-heading">
          <div>
            <h1>Repository benchmarks</h1>
            <p className="subtitle">
              Give each model the same repository and tools, then grade the result with tests.
            </p>
          </div>
          <span className={`badge ${dockerAvailable ? "live" : "error"}`}>
            <Container size={12} />
            {dockerAvailable ? "Docker isolated" : "Docker unavailable"}
          </span>
        </div>

        {!dockerAvailable && (
          <div className="notice error-notice">
            <AlertTriangle size={16} />
            Docker is not reachable. Agent execution is disabled rather than running model-generated commands on your host.
          </div>
        )}

        <div className="agent-stat-grid">
          <div className="card metric-card">
            <div className="metric-label">Latest run success <CheckCircle2 size={15} /></div>
            <div className="metric-value">
              {attempts.length
                ? `${Math.round((successful.length / attempts.length) * 100)}%`
                : "—"}
            </div>
            <div className="metric-detail">
              {successful.length}/{validAttempts.length} valid attempts passed all tests
            </div>
          </div>
          <div className="card metric-card">
            <div className="metric-label">Cost per success <CircleDollarSign size={15} /></div>
            <div className="metric-value">
              {successful.length ? formatCost(totalCost / successful.length) : "—"}
            </div>
            <div className="metric-detail">Total spend divided by solved attempts</div>
          </div>
          <div className="card metric-card">
            <div className="metric-label">Total spend <FlaskConical size={15} /></div>
            <div className="metric-value">{formatCost(totalCost)}</div>
            <div className="metric-detail">Provider-reported token usage</div>
          </div>
          <div className="card metric-card">
            <div className="metric-label">Average time <Clock3 size={15} /></div>
            <div className="metric-value">
              {validAttempts.length
                ? formatLatency(average(validAttempts.map((attempt) => attempt.latencyMs)))
                : "—"}
            </div>
            <div className="metric-detail">Including tool calls and final grading</div>
          </div>
        </div>

        <div className="agent-form">
          <section className="card form-section">
            <h2>New agent run</h2>
            <p>
              Models receive the same task, workspace, tools, step limit, and wall-clock limit.
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 120px", gap: 12 }}>
              <label>
                <span style={{ display: "block", fontSize: 11, fontWeight: 600, marginBottom: 7 }}>
                  Run name
                </span>
                <input
                  className="text-input"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Retry utility baseline"
                />
              </label>
              <label>
                <span style={{ display: "block", fontSize: 11, fontWeight: 600, marginBottom: 7 }}>
                  Repetitions
                </span>
                <input
                  className="text-input"
                  type="number"
                  min={1}
                  max={10}
                  value={repetitions}
                  onChange={(event) => setRepetitions(Number(event.target.value))}
                />
              </label>
            </div>

            <h3 style={{ fontSize: 12, margin: "22px 0 10px" }}>Models</h3>
            <div className="selection-grid">
              {models.map((model) => {
                const selected = selectedModels.includes(model.key);
                return (
                  <label
                    key={model.key}
                    className={`selection-card ${selected ? "selected" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleModel(model.key)}
                    />
                    <div className="selection-card-top">
                      <div>
                        <div className="selection-card-title">{model.name}</div>
                        <div className="selection-card-provider">{model.providerLabel}</div>
                      </div>
                      <span className="check">
                        {selected && <CheckCircle2 size={12} />}
                      </span>
                    </div>
                    <p className="selection-card-description">
                      {model.configured ? "Credentials detected" : "Not configured"}
                    </p>
                  </label>
                );
              })}
            </div>

            <h3 style={{ fontSize: 12, margin: "22px 0 10px" }}>Tasks</h3>
            <div className="agent-task-list">
              {initialTasks.map((task) => {
                const selected = selectedTasks.includes(task.id);
                return (
                  <label
                    key={task.id}
                    className={`agent-task ${selected ? "selected" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleTask(task.id)}
                    />
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <h3>{task.title}</h3>
                        <span className="difficulty">{task.difficulty}</span>
                      </div>
                      <p>{task.description}</p>
                      <p style={{ marginTop: 7 }}>
                        {task.category} · {task.timeLimitSeconds}s limit · {task.maxSteps} steps
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>

            {error && (
              <div className="notice error-notice" style={{ marginTop: 18 }}>
                <XCircle size={15} /> {error}
              </div>
            )}
            {validation && (
              <div
                className={`notice ${validation.error || !validation.calibrated ? "error-notice" : ""}`}
                style={{ marginTop: 18, display: "block" }}
              >
                <div style={{ display: "flex", gap: 9, alignItems: "center" }}>
                  {validation.error ? (
                    <XCircle size={15} />
                  ) : validation.calibrated ? (
                    <ShieldCheck size={15} />
                  ) : (
                    <AlertTriangle size={15} />
                  )}
                  <strong>
                    {validation.error
                      ? validation.error
                      : validation.calibrated
                        ? `All ${validation.results?.length || 0} tasks calibrated: reference passes, baseline fails.`
                        : "Some tasks failed calibration. Review the results below."}
                  </strong>
                </div>
                {validation.results && (
                  <div style={{ marginTop: 10, display: "grid", gap: 5 }}>
                    {validation.results.map((result) => (
                      <div key={result.taskId} style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                        <span>{result.title}</span>
                        <span>
                          {result.calibrated ? "✓" : "✗"} reference {result.reference.testsPassed}/{result.reference.testsTotal} · baseline {result.baseline.passed ? "unexpectedly passed" : "fails"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="form-actions" style={{ marginTop: 22 }}>
              <p>{attemptsPlanned} attempts planned</p>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  className="button"
                  onClick={validateReference}
                  disabled={validating}
                >
                  {validating ? (
                    <LoaderCircle size={14} className="spin" />
                  ) : (
                    <ShieldCheck size={14} />
                  )}
                  Calibrate suite
                </button>
                <button
                  className="button primary"
                  onClick={startRun}
                  disabled={
                    running ||
                    !dockerAvailable ||
                    !selectedModels.length ||
                    !selectedTasks.length
                  }
                >
                  {running ? (
                    <LoaderCircle size={14} className="spin" />
                  ) : (
                    <Play size={14} />
                  )}
                  {running ? "Running agents…" : "Start agent run"}
                </button>
              </div>
            </div>
          </section>

          <aside className="agent-summary">
            <section className="card form-section">
              <h2>Model comparison</h2>
              <p>Across {runs.length} saved run{runs.length === 1 ? "" : "s"}</p>
              <div className="model-list">
                {modelSummaries.map((summary) => (
                  <div key={summary.key}>
                    <div className="model-row-head">
                      <span className="model-name">
                        <span
                          className="legend-dot"
                          style={{ background: summary.model?.color }}
                        />
                        {summary.model?.name}
                      </span>
                      <span className="model-score">
                        {summary.solved}/{summary.attempts} · {Math.round(summary.successRate * 100)}%
                      </span>
                    </div>
                    <div className="progress">
                      <span
                        style={{
                          width: `${summary.successRate * 100}%`,
                          background: summary.model?.color,
                        }}
                      />
                    </div>
                    <div className="model-meta">
                      <span>
                        95% CI {Math.round(summary.successRateLow * 100)}–{Math.round(summary.successRateHigh * 100)}%
                      </span>
                      <span>±{formatLatency(summary.latencyStdDevMs)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="card form-section">
              <h2>Run history</h2>
              <p>Persisted locally in data/agent-runs.json</p>
              <div className="model-list">
                {runs.slice(0, 8).map((run) => (
                  <div key={run.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="task-title" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {run.name}
                      </div>
                      <div className="task-category">
                        {formatDate(run.createdAt)} · {run.attempts.filter((attempt) => attempt.passed).length}/{run.attempts.length} passed
                        {run.archived ? " · archived" : ""}
                      </div>
                    </div>
                    {run.status === "running" && (
                      <button className="icon-button" onClick={() => stopRun(run.id)} aria-label="Stop run">
                        <XCircle size={13} />
                      </button>
                    )}
                    <button
                      className="icon-button"
                      onClick={() => repeatRun(run.id, 2)}
                      aria-label="Run two more repetitions"
                      title="Run two more repetitions"
                    >
                      <RefreshCw size={13} />
                    </button>
                    {!run.archived && (
                      <button className="icon-button" onClick={() => archiveRun(run.id)} aria-label="Archive run">
                        <ArrowLeft size={13} style={{ transform: "rotate(90deg)" }} />
                      </button>
                    )}
                    <button className="icon-button" onClick={() => removeRun(run.id)} aria-label="Delete run">
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
                {!runs.length && <p className="panel-subtitle">No runs yet.</p>}
              </div>
              <button className="button" style={{ marginTop: 16, width: "100%" }} onClick={refreshRuns}>
                <RefreshCw size={13} /> Refresh runs
              </button>
            </section>
          </aside>
        </div>

        {latestRun && latestTaskIds.length > 0 && latestModels.length > 0 && (
          <section className="card table-card" style={{ marginTop: 20 }}>
            <div className="table-toolbar">
              <div>
                <h2>Task reliability</h2>
                <p className="panel-subtitle">
                  Solved attempts / total attempts per task. Use this to find task-type weaknesses.
                </p>
              </div>
            </div>
            <div className="agent-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Task</th>
                    {latestModels.map((key) => (
                      <th key={key}>{modelMap[key]?.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {latestTaskIds.map((taskId) => (
                    <tr key={taskId}>
                      <td>
                        <div className="task-title">{taskMap[taskId]?.title || taskId}</div>
                        <div className="task-category">{taskMap[taskId]?.difficulty}</div>
                      </td>
                      {latestModels.map((modelKey) => {
                        const stat = taskModelStats.find(
                          (item) => item.taskId === taskId && item.modelKey === modelKey,
                        );
                        const rate = stat?.successRate || 0;
                        return (
                          <td key={modelKey}>
                            <span className={`badge ${rate === 1 ? "success" : rate === 0 ? "error" : ""}`}>
                              {stat?.solved || 0}/{stat?.attempts || 0} · {Math.round(rate * 100)}%
                            </span>
                            {stat && stat.attempts > 1 && (
                              <div className="task-category" style={{ marginTop: 5 }}>
                                {formatLatency(stat.meanLatencyMs)} avg
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {latestRun && attempts.length > 0 && (
          <section className="card table-card" style={{ marginTop: 20 }}>
            <div className="table-toolbar">
              <div>
                <h2>Attempts · {latestRun.name}</h2>
                <p className="panel-subtitle">Select an attempt to inspect its tools and test output.</p>
              </div>
              <span className={`badge ${latestRun.status === "completed" ? "live" : "error"}`}>
                {latestRun.status}
              </span>
            </div>
            <div className="agent-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Model</th>
                    <th>Task</th>
                    <th>Result</th>
                    <th>Steps / tools</th>
                    <th>Latency</th>
                    <th>Tokens</th>
                    <th>Cost</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((attempt) => (
                    <tr
                      key={attempt.id}
                      className="clickable"
                      onClick={() => setSelectedAttempt(attempt)}
                    >
                      <td>
                        <div className="model-name">
                          <span
                            className="legend-dot"
                            style={{ background: modelMap[attempt.modelKey]?.color }}
                          />
                          {modelMap[attempt.modelKey]?.name}
                        </div>
                      </td>
                      <td>
                        <div className="task-title">{taskMap[attempt.taskId]?.title}</div>
                        <div className="task-category">
                          {attempt.testsPassed}/{attempt.testsTotal} tests
                        </div>
                      </td>
                      <td>
                        <span className={`badge ${attempt.passed ? "success" : "error"}`}>
                          {attempt.status === "harness-error"
                            ? "Harness error"
                            : attempt.passed
                              ? "Solved"
                              : "Failed"}
                        </span>
                      </td>
                      <td>{attempt.steps} / {attempt.toolCalls}</td>
                      <td>{formatLatency(attempt.latencyMs)}</td>
                      <td>{formatNumber(attempt.inputTokens + attempt.outputTokens)}</td>
                      <td>{formatCost(attempt.costUsd)}</td>
                      <td><ChevronRight size={14} color="#97a199" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {selectedAttempt && (
        <AttemptModal
          attempt={selectedAttempt}
          modelName={modelMap[selectedAttempt.modelKey]?.name || selectedAttempt.modelKey}
          taskName={taskMap[selectedAttempt.taskId]?.title || selectedAttempt.taskId}
          onClose={() => setSelectedAttempt(null)}
        />
      )}
    </div>
  );
}

function AttemptModal({
  attempt,
  modelName,
  taskName,
  onClose,
}: {
  attempt: AgentAttempt;
  modelName: string;
  taskName: string;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"trace" | "tests" | "summary">("trace");
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-header">
          <div>
            <h2>{taskName}</h2>
            <p>{modelName} · {attempt.executor} · {attempt.id}</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </div>
        <div className="modal-body">
          <div className="stat-row">
            <div className="mini-stat">
              <div className="mini-stat-label">Result</div>
              <div className="mini-stat-value">{attempt.passed ? "Solved" : "Failed"}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">Tests</div>
              <div className="mini-stat-value">{attempt.testsPassed}/{attempt.testsTotal}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">Steps / tools</div>
              <div className="mini-stat-value">{attempt.steps} / {attempt.toolCalls}</div>
            </div>
            <div className="mini-stat">
              <div className="mini-stat-label">Cost</div>
              <div className="mini-stat-value">{formatCost(attempt.costUsd)}</div>
            </div>
          </div>

          {attempt.error && (
            <div className="notice error-notice">
              <AlertTriangle size={15} /> {attempt.error}
            </div>
          )}

          <div className="result-tabs">
            <button className={`result-tab ${tab === "trace" ? "active" : ""}`} onClick={() => setTab("trace")}>
              Tool trace ({attempt.trace.length})
            </button>
            <button className={`result-tab ${tab === "tests" ? "active" : ""}`} onClick={() => setTab("tests")}>
              Test output
            </button>
            <button className={`result-tab ${tab === "summary" ? "active" : ""}`} onClick={() => setTab("summary")}>
              Final message
            </button>
          </div>

          {tab === "trace" && (
            <div className="agent-trace">
              {attempt.trace.map((entry, index) => (
                <div className="agent-trace-item" key={`${entry.step}-${index}`}>
                  <div className="agent-trace-head">
                    <strong>Step {entry.step} · {entry.tool}</strong>
                    <span style={{ color: entry.isError ? "#a13838" : "#68736d" }}>
                      {entry.isError ? "Error" : "OK"} · {formatLatency(entry.durationMs)}
                    </span>
                  </div>
                  <pre className="agent-trace-body">
                    {JSON.stringify(entry.input, null, 2)}
                    {"\n\n--- output ---\n"}
                    {entry.output}
                  </pre>
                </div>
              ))}
              {!attempt.trace.length && <div className="empty">No tool calls recorded.</div>}
            </div>
          )}
          {tab === "tests" && (
            <pre className="output">{attempt.testOutput || "No test output recorded."}</pre>
          )}
          {tab === "summary" && (
            <pre className="output">{attempt.finalMessage || "No final message recorded."}</pre>
          )}
        </div>
      </div>
    </div>
  );
}
