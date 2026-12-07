"use client";

import {
  Activity,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Database,
  FlaskConical,
  Gauge,
  History,
  Layers3,
  LayoutDashboard,
  LoaderCircle,
  Play,
  Plus,
  RotateCcw,
  TerminalSquare,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCost, formatDate, formatLatency, formatNumber } from "@/lib/format";
import type {
  EvalRun,
  ModelKey,
  PublicModel,
  RunRequest,
  TaskResult,
  TaskSummary,
} from "@/lib/types";

type View = "overview" | "runs" | "new";

interface DashboardProps {
  initialRuns: EvalRun[];
  models: PublicModel[];
  tasks: TaskSummary[];
}

function average(values: number[]) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function aggregate(run: EvalRun, modelKey: ModelKey) {
  const results = run.results.filter(
    (result) => result.modelKey === modelKey && result.status === "success",
  );
  return {
    score: average(results.map((result) => result.score)),
    latency: average(results.map((result) => result.latencyMs)),
    cost: results.reduce((sum, result) => sum + result.costUsd, 0),
    passed: results.filter((result) => result.passed).length,
    count: results.length,
    tokens: results.reduce(
      (sum, result) => sum + result.inputTokens + result.outputTokens,
      0,
    ),
  };
}

function ModelDot({ model }: { model: PublicModel }) {
  return <span className="legend-dot" style={{ background: model.color }} />;
}

export function Dashboard({ initialRuns, models, tasks }: DashboardProps) {
  const [runs, setRuns] = useState(initialRuns);
  const [selectedRunId, setSelectedRunId] = useState(initialRuns[0]?.id);
  const [view, setView] = useState<View>("overview");
  const [selectedResult, setSelectedResult] = useState<{
    taskId: string;
    modelKey: ModelKey;
  } | null>(null);

  const selectedRun = runs.find((run) => run.id === selectedRunId) || runs[0];
  const modelMap = useMemo(
    () => Object.fromEntries(models.map((model) => [model.key, model])) as Record<ModelKey, PublicModel>,
    [models],
  );
  const taskMap = useMemo(
    () => Object.fromEntries(tasks.map((task) => [task.id, task])) as Record<string, TaskSummary>,
    [tasks],
  );

  async function refreshRuns(preferId?: string) {
    const response = await fetch("/api/runs", { cache: "no-store" });
    const nextRuns = (await response.json()) as EvalRun[];
    setRuns(nextRuns);
    setSelectedRunId(preferId || nextRuns[0]?.id);
  }

  async function removeRun(id: string) {
    await fetch(`/api/runs?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const nextRuns = runs.filter((run) => run.id !== id);
    setRuns(nextRuns);
    if (selectedRunId === id) setSelectedRunId(nextRuns[0]?.id);
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark"><FlaskConical size={18} /></span>
          Ergo Eval
        </div>
        <div className="nav-label">Workspace</div>
        <button className={`nav-item ${view === "overview" ? "active" : ""}`} onClick={() => setView("overview")}>
          <LayoutDashboard size={16} /> Overview
        </button>
        <button className={`nav-item ${view === "runs" ? "active" : ""}`} onClick={() => setView("runs")}>
          <History size={16} /> Run history
        </button>
        <button className={`nav-item ${view === "new" ? "active" : ""}`} onClick={() => setView("new")}>
          <Plus size={16} /> New evaluation
        </button>
        <a className="nav-item" href="/agent">
          <TerminalSquare size={16} /> Agent benchmarks
        </a>
        <div className="nav-label">Evaluation suite</div>
        <div style={{ padding: "0 12px", color: "#aabbb1", fontSize: 12, lineHeight: 2 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}><span>Tasks</span><span>{tasks.length}</span></div>
          <div style={{ display: "flex", justifyContent: "space-between" }}><span>Models</span><span>{models.length}</span></div>
          <div style={{ display: "flex", justifyContent: "space-between" }}><span>Runs</span><span>{runs.length}</span></div>
        </div>
        <div className="sidebar-footer">
          <strong>Deterministic evaluation</strong><br />
          Exact answers, JSON equality, and transparent rule-based rubrics. No LLM judge.
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumb">Workspace / <strong>{view === "new" ? "New evaluation" : view === "runs" ? "Run history" : "Overview"}</strong></div>
          {view !== "new" && (
            <button className="button primary" onClick={() => setView("new")}>
              <Play size={14} /> Run evaluation
            </button>
          )}
        </header>
        <div className="content">
          {view === "new" ? (
            <NewEvaluation
              models={models}
              tasks={tasks}
              onCancel={() => setView("overview")}
              onCreated={async (run) => {
                await refreshRuns(run.id);
                setView("overview");
              }}
            />
          ) : view === "runs" ? (
            <RunHistory
              runs={runs}
              models={modelMap}
              tasks={taskMap}
              onOpen={(id) => { setSelectedRunId(id); setView("overview"); }}
              onDelete={removeRun}
            />
          ) : selectedRun ? (
            <Overview
              run={selectedRun}
              runs={runs}
              models={models}
              modelMap={modelMap}
              taskMap={taskMap}
              onSelectRun={setSelectedRunId}
              onInspect={(taskId, modelKey) => setSelectedResult({ taskId, modelKey })}
            />
          ) : (
            <div className="card empty">No runs yet. Start a new evaluation.</div>
          )}
        </div>
      </main>

      {selectedResult && selectedRun && (
        <ResultModal
          run={selectedRun}
          taskId={selectedResult.taskId}
          modelKey={selectedResult.modelKey}
          modelMap={modelMap}
          taskMap={taskMap}
          onClose={() => setSelectedResult(null)}
          onChangeModel={(modelKey) => setSelectedResult({ ...selectedResult, modelKey })}
        />
      )}
    </div>
  );
}

function Overview({
  run,
  runs,
  models,
  modelMap,
  taskMap,
  onSelectRun,
  onInspect,
}: {
  run: EvalRun;
  runs: EvalRun[];
  models: PublicModel[];
  modelMap: Record<ModelKey, PublicModel>;
  taskMap: Record<string, TaskSummary>;
  onSelectRun: (id: string) => void;
  onInspect: (taskId: string, modelKey: ModelKey) => void;
}) {
  const stats = run.models.map((key) => ({ key, model: modelMap[key], ...aggregate(run, key) }));
  const winner = [...stats].sort((a, b) => b.score - a.score)[0];
  const fastest = [...stats].filter((stat) => stat.count).sort((a, b) => a.latency - b.latency)[0];
  const successful = run.results.filter((result) => result.status === "success");
  const chartData = run.taskIds.map((taskId) => {
    const row: Record<string, string | number> = { task: taskMap[taskId]?.title || taskId };
    for (const key of run.models) {
      row[key] = run.results.find((result) => result.taskId === taskId && result.modelKey === key)?.score || 0;
    }
    return row;
  });

  return (
    <>
      <div className="page-heading">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <h1 style={{ margin: 0 }}>{run.name}</h1>
            <span className={`badge ${run.isDemo ? "demo" : "live"}`}>{run.isDemo ? "Illustrative demo" : "Live results"}</span>
          </div>
          <p className="subtitle">{formatDate(run.createdAt)} · {run.taskIds.length} tasks · {run.models.length} models · {run.results.length} responses</p>
        </div>
        <div className="run-picker">
          <select value={run.id} onChange={(event) => onSelectRun(event.target.value)} aria-label="Select run">
            {runs.map((item) => <option key={item.id} value={item.id}>{item.name} {item.isDemo ? "(demo)" : ""}</option>)}
          </select>
        </div>
      </div>

      <div className="metric-grid">
        <div className="card metric-card">
          <div className="metric-label">Best quality score <Gauge size={16} /></div>
          <div className="metric-value">{winner?.score.toFixed(1) || "—"}%</div>
          <div className="metric-detail">{winner?.model.name || "No results"} · {winner?.passed || 0}/{winner?.count || 0} tasks passed</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Fastest average <Clock3 size={16} /></div>
          <div className="metric-value">{fastest ? formatLatency(fastest.latency) : "—"}</div>
          <div className="metric-detail">{fastest?.model.name || "No results"} response latency</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Total run cost <CircleDollarSign size={16} /></div>
          <div className="metric-value">{formatCost(successful.reduce((sum, result) => sum + result.costUsd, 0))}</div>
          <div className="metric-detail">Estimated from provider token usage</div>
        </div>
        <div className="card metric-card">
          <div className="metric-label">Tokens processed <Database size={16} /></div>
          <div className="metric-value">{formatNumber(successful.reduce((sum, result) => sum + result.inputTokens + result.outputTokens, 0))}</div>
          <div className="metric-detail">Input + output across all models</div>
        </div>
      </div>

      <div className="dashboard-grid">
        <section className="card panel">
          <div className="panel-header">
            <div><h2 className="panel-title">Score by task</h2><p className="panel-subtitle">Quality score from 0–100. Higher is better.</p></div>
            <BarChart3 size={17} color="#7a857e" />
          </div>
          <div style={{ width: "100%", height: 290 }}>
            <ResponsiveContainer>
              <BarChart data={chartData} barGap={3} barCategoryGap="24%">
                <CartesianGrid vertical={false} stroke="#e8ece8" />
                <XAxis dataKey="task" tick={{ fontSize: 10, fill: "#68736d" }} tickLine={false} axisLine={false} interval={0} angle={chartData.length > 5 ? -20 : 0} textAnchor={chartData.length > 5 ? "end" : "middle"} height={chartData.length > 5 ? 65 : 35} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: "#68736d" }} tickLine={false} axisLine={false} width={28} />
                <Tooltip contentStyle={{ borderRadius: 8, border: "1px solid #e2e7e2", fontSize: 11 }} cursor={{ fill: "#f4f7f4" }} />
                {run.models.map((key) => <Bar key={key} dataKey={key} name={modelMap[key]?.name} fill={modelMap[key]?.color} radius={[3, 3, 0, 0]} maxBarSize={28} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="legend">
            {run.models.map((key) => <div className="legend-item" key={key}><ModelDot model={modelMap[key]} />{modelMap[key]?.name}</div>)}
          </div>
        </section>

        <section className="card panel">
          <div className="panel-header">
            <div><h2 className="panel-title">Model summary</h2><p className="panel-subtitle">Quality, speed, and spend at a glance.</p></div>
            <Layers3 size={17} color="#7a857e" />
          </div>
          <div className="model-list">
            {stats.map((stat) => (
              <div key={stat.key}>
                <div className="model-row-head">
                  <div className="model-name"><ModelDot model={stat.model} />{stat.model.name}</div>
                  <span className="model-score">{stat.score.toFixed(1)}%</span>
                </div>
                <div className="progress"><span style={{ width: `${stat.score}%`, background: stat.model.color }} /></div>
                <div className="model-meta"><span>{formatLatency(stat.latency)} avg</span><span>{formatCost(stat.cost)}</span><span>{stat.passed}/{stat.count} passed</span></div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="card table-card">
        <div className="table-toolbar">
          <div><h2>Task results</h2><p className="panel-subtitle">Select a result to inspect its raw output and operational metrics.</p></div>
          <span className="badge"><Search size={11} /> Response inspector</span>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Task</th>{run.models.map((key) => <th key={key}>{modelMap[key]?.name}</th>)}</tr></thead>
            <tbody>
              {run.taskIds.map((taskId) => (
                <tr key={taskId}>
                  <td><div className="task-title">{taskMap[taskId]?.title}</div><div className="task-category">{taskMap[taskId]?.category}</div></td>
                  {run.models.map((key) => {
                    const result = run.results.find((item) => item.taskId === taskId && item.modelKey === key);
                    return (
                      <td key={key} className="result-cell">
                        {result && <button onClick={() => onInspect(taskId, key)} style={{ border: 0, background: "transparent", padding: 0, width: "100%", textAlign: "left" }}>
                          <div className="result-top">
                            <span className={`badge ${result.status === "error" ? "error" : result.passed ? "success" : ""}`}>{result.status === "error" ? "Error" : `${result.score}%`}</span>
                            <ChevronRight size={13} color="#97a199" />
                          </div>
                          <div className="result-latency">{formatLatency(result.latencyMs)} · {formatCost(result.costUsd)}</div>
                        </button>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function NewEvaluation({
  models,
  tasks,
  onCancel,
  onCreated,
}: {
  models: PublicModel[];
  tasks: TaskSummary[];
  onCancel: () => void;
  onCreated: (run: EvalRun) => Promise<void>;
}) {
  const [selectedModels, setSelectedModels] = useState<ModelKey[]>(models.map((model) => model.key));
  const [selectedTasks, setSelectedTasks] = useState<string[]>(tasks.filter((task) => task.id !== "long-context-retrieval").map((task) => task.id));
  const [mode, setMode] = useState<RunRequest["mode"]>("demo");
  const [name, setName] = useState("");
  const [maxTokens, setMaxTokens] = useState(8192);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const toggleModel = (key: ModelKey) => setSelectedModels((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key]);
  const toggleTask = (id: string) => setSelectedTasks((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);

  async function submit() {
    setRunning(true);
    setError("");
    try {
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, models: selectedModels, taskIds: selectedTasks, mode, maxTokens }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "Evaluation failed");
      await onCreated(body as EvalRun);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Evaluation failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div><h1>New evaluation</h1><p className="subtitle">Compare model quality, latency, and cost on a repeatable task suite.</p></div>
      </div>
      <div className="form-grid">
        <section className="card form-section">
          <h2>Run configuration</h2>
          <p>Name this run and choose whether to call real providers or generate illustrative data.</p>
          <div className="mode-toggle">
            <button className={mode === "demo" ? "active" : ""} onClick={() => setMode("demo")}>Demo results</button>
            <button className={mode === "live" ? "active" : ""} onClick={() => setMode("live")}>Live providers</button>
          </div>
          <div className="notice"><Sparkles size={15} style={{ flexShrink: 0, marginTop: 1 }} /><span>{mode === "demo" ? "Demo mode creates clearly labeled illustrative results without calling external APIs. It is useful for exploring the dashboard, not for drawing benchmark conclusions." : "Live mode sends prompts to the selected providers and incurs provider charges. Credentials are read from environment variables and never sent to the browser."}</span></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 180px", gap: 14 }}>
            <label><span style={{ display: "block", fontSize: 11, fontWeight: 600, marginBottom: 7 }}>Run name</span><input className="text-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Coding suite baseline" /></label>
            <label><span style={{ display: "block", fontSize: 11, fontWeight: 600, marginBottom: 7 }}>Max output tokens</span><input className="text-input" type="number" min={64} max={32000} step={64} value={maxTokens} onChange={(event) => setMaxTokens(Number(event.target.value))} disabled={mode === "demo"} /></label>
          </div>
        </section>

        <section className="card form-section">
          <h2>Models</h2><p>Select one or more models. Live runs require provider credentials.</p>
          <div className="selection-grid">
            {models.map((model) => {
              const selected = selectedModels.includes(model.key);
              return <label key={model.key} className={`selection-card ${selected ? "selected" : ""}`}>
                <input type="checkbox" checked={selected} onChange={() => toggleModel(model.key)} />
                <div className="selection-card-top"><div><div className="selection-card-title">{model.name}</div><div className="selection-card-provider">{model.providerLabel}</div></div><span className="check">{selected && <Check size={12} />}</span></div>
                <p className="selection-card-description">{model.description}</p>
                <div style={{ marginTop: 12, fontSize: 10, color: "#68736d", display: "flex", alignItems: "center", gap: 6 }}><span className={`status-dot ${model.configured ? "ready" : ""}`} />{model.configured ? "Credentials detected" : "Not configured"}</div>
              </label>;
            })}
          </div>
        </section>

        <section className="card form-section">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}><div><h2>Evaluation tasks</h2><p>{selectedTasks.length} of {tasks.length} selected. Each task has a deterministic rubric.</p></div><button className="button" onClick={() => setSelectedTasks(selectedTasks.length === tasks.length ? [] : tasks.map((task) => task.id))}>{selectedTasks.length === tasks.length ? "Clear all" : "Select all"}</button></div>
          <div className="task-picker">
            {tasks.map((task) => <label key={task.id} className={`task-option ${selectedTasks.includes(task.id) ? "selected" : ""}`}>
              <input type="checkbox" checked={selectedTasks.includes(task.id)} onChange={() => toggleTask(task.id)} />
              <div><strong>{task.title}</strong><span>{task.category} · ~{formatNumber(task.estimatedInputTokens)} input tokens<br />{task.description}</span></div>
            </label>)}
          </div>
        </section>

        {error && <div className="notice error-notice"><X size={15} style={{ flexShrink: 0 }} />{error}</div>}
        <div className="form-actions">
          <p>{selectedModels.length * selectedTasks.length} model-task runs will be created.</p>
          <div style={{ display: "flex", gap: 9 }}><button className="button" onClick={onCancel} disabled={running}>Cancel</button><button className="button primary" onClick={submit} disabled={running || !selectedModels.length || !selectedTasks.length}>{running ? <LoaderCircle size={14} className="spin" /> : <Play size={14} />}{running ? "Running evaluation…" : mode === "demo" ? "Create demo run" : "Start live evaluation"}</button></div>
        </div>
      </div>
    </>
  );
}

function RunHistory({ runs, models, tasks, onOpen, onDelete }: { runs: EvalRun[]; models: Record<ModelKey, PublicModel>; tasks: Record<string, TaskSummary>; onOpen: (id: string) => void; onDelete: (id: string) => Promise<void> }) {
  return <>
    <div className="page-heading"><div><h1>Run history</h1><p className="subtitle">Reopen prior runs to inspect responses or compare a new baseline.</p></div></div>
    <section className="card table-card">
      <div className="table-wrap"><table><thead><tr><th>Run</th><th>Models</th><th>Tasks</th><th>Avg. quality</th><th>Cost</th><th>Created</th><th /></tr></thead><tbody>
        {runs.map((run) => {
          const stats = run.models.map((key) => aggregate(run, key));
          const avgScore = average(stats.map((stat) => stat.score));
          const cost = run.results.reduce((sum, result) => sum + result.costUsd, 0);
          return <tr key={run.id} className="clickable" onClick={() => onOpen(run.id)}>
            <td><div className="task-title">{run.name}</div><span className={`badge ${run.isDemo ? "demo" : "live"}`}>{run.isDemo ? "Demo" : "Live"}</span></td>
            <td><div style={{ display: "flex", gap: 5 }}>{run.models.map((key) => <ModelDot key={key} model={models[key]} />)}</div></td>
            <td>{run.taskIds.length}</td><td><strong>{avgScore.toFixed(1)}%</strong></td><td>{formatCost(cost)}</td><td style={{ color: "#68736d", whiteSpace: "nowrap" }}>{formatDate(run.createdAt)}</td>
            <td><button className="icon-button" aria-label="Delete run" onClick={(event) => { event.stopPropagation(); void onDelete(run.id); }}><Trash2 size={14} /></button></td>
          </tr>;
        })}
      </tbody></table></div>
      {!runs.length && <div className="empty">No evaluation runs yet.</div>}
    </section>
  </>;
}

function ResultModal({ run, taskId, modelKey, modelMap, taskMap, onClose, onChangeModel }: { run: EvalRun; taskId: string; modelKey: ModelKey; modelMap: Record<ModelKey, PublicModel>; taskMap: Record<string, TaskSummary>; onClose: () => void; onChangeModel: (key: ModelKey) => void }) {
  const result: TaskResult | undefined = run.results.find((item) => item.taskId === taskId && item.modelKey === modelKey);
  const task = taskMap[taskId];
  if (!result) return null;
  return <div className="modal-backdrop" onClick={onClose}>
    <div className="modal" onClick={(event) => event.stopPropagation()}>
      <div className="modal-header"><div><h2>{task?.title}</h2><p>{modelMap[modelKey]?.providerLabel} · {modelMap[modelKey]?.modelId}</p></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={19} /></button></div>
      <div className="modal-body">
        <div className="result-tabs">{run.models.map((key) => <button key={key} className={`result-tab ${key === modelKey ? "active" : ""}`} onClick={() => onChangeModel(key)}>{modelMap[key]?.name}</button>)}</div>
        <div className="stat-row">
          <div className="mini-stat"><div className="mini-stat-label">Quality score</div><div className="mini-stat-value">{result.status === "error" ? "Error" : `${result.score}%`}</div></div>
          <div className="mini-stat"><div className="mini-stat-label">Latency</div><div className="mini-stat-value">{formatLatency(result.latencyMs)}</div></div>
          <div className="mini-stat"><div className="mini-stat-label">Tokens</div><div className="mini-stat-value">{formatNumber(result.inputTokens + result.outputTokens)}</div></div>
          <div className="mini-stat"><div className="mini-stat-label">Estimated cost</div><div className="mini-stat-value">{formatCost(result.costUsd)}</div></div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}><span className={`badge ${result.status === "error" ? "error" : result.passed ? "success" : ""}`}>{result.status === "error" ? "Provider error" : result.passed ? "Passed rubric" : "Did not pass rubric"}</span><span style={{ color: "#68736d", fontSize: 10 }}>{formatNumber(result.inputTokens)} input · {formatNumber(result.outputTokens)} output</span></div>
        <pre className="output">{result.error || result.output || "No output returned."}</pre>
      </div>
    </div>
  </div>;
}
