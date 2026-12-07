import { execFile } from "node:child_process";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
export const AGENT_ROOT = path.join(process.cwd(), "data", "agent-runs");

export interface CommandResult {
  command: string;
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  timedOut: boolean;
}

export function safeResolve(root: string, relativePath: string) {
  const resolved = path.resolve(root, relativePath);
  if (resolved !== root && !resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error("Path escapes the task workspace");
  }
  return resolved;
}

export async function prepareWorkspace(taskId: string, taskRoot: string, runId: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(taskId) || !/^[a-zA-Z0-9_-]+$/.test(runId)) {
    throw new Error("Invalid task or run ID");
  }
  const runRoot = path.join(AGENT_ROOT, runId, taskId);
  const workspace = path.join(runRoot, "workspace");
  await mkdir(runRoot, { recursive: true });
  await cp(path.join(taskRoot, "workspace"), workspace, { recursive: true });
  return { runRoot, workspace };
}

export async function listWorkspaceFiles(workspace: string) {
  const files: string[] = [];
  async function walk(directory: string, prefix = "") {
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const relative = path.join(prefix, entry.name);
      if (entry.isDirectory()) await walk(path.join(directory, entry.name), relative);
      else files.push(relative);
    }
  }
  await walk(workspace);
  return files.sort();
}

export async function readWorkspaceFile(workspace: string, relativePath: string) {
  const target = safeResolve(workspace, relativePath);
  const content = await readFile(target, "utf8");
  if (content.length > 60_000) {
    return `${content.slice(0, 60_000)}\n… [truncated ${content.length - 60_000} characters]`;
  }
  return content;
}

export async function writeWorkspaceFile(
  workspace: string,
  relativePath: string,
  content: string,
) {
  if (content.length > 200_000) throw new Error("File content is too large");
  const target = safeResolve(workspace, relativePath);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, content, "utf8");
}

export async function runLocalCommand(
  workspace: string,
  command: string,
  timeoutMs: number,
): Promise<CommandResult> {
  const startedAt = performance.now();
  try {
    const result = await execFileAsync("sh", ["-lc", command], {
      cwd: workspace,
      timeout: timeoutMs,
      maxBuffer: 2_000_000,
      env: { ...process.env, NODE_ENV: "test", NO_COLOR: "1" },
    });
    return {
      command,
      exitCode: 0,
      stdout: result.stdout.slice(-30_000),
      stderr: result.stderr.slice(-15_000),
      durationMs: Math.round(performance.now() - startedAt),
      timedOut: false,
    };
  } catch (error) {
    const failure = error as Error & {
      code?: number | string;
      signal?: string;
      stdout?: string;
      stderr?: string;
      killed?: boolean;
    };
    return {
      command,
      exitCode: typeof failure.code === "number" ? failure.code : 1,
      stdout: (failure.stdout || "").slice(-30_000),
      stderr: (failure.stderr || failure.message || "").slice(-15_000),
      durationMs: Math.round(performance.now() - startedAt),
      timedOut: Boolean(failure.killed || failure.signal === "SIGTERM"),
    };
  }
}

export async function dockerAvailable() {
  try {
    await execFileAsync("docker", ["info", "--format", "{{.ServerVersion}}"], {
      timeout: 5_000,
    });
    return true;
  } catch {
    return false;
  }
}

export async function runDockerCommand(
  workspace: string,
  command: string,
  timeoutMs: number,
  options?: {
    hiddenDir?: string;
    hiddenMountPath?: string;
    networkEnabled?: boolean;
  },
): Promise<CommandResult> {
  const startedAt = performance.now();
  const name = `ergo-eval-${crypto.randomUUID().slice(0, 12)}`;
  const image = process.env.EVAL_SANDBOX_IMAGE || "node:22-bookworm-slim";
  const args = [
    "run",
    "--rm",
    "--name",
    name,
    "--network",
    options?.networkEnabled ? "bridge" : "none",
    "--cpus",
    process.env.EVAL_SANDBOX_CPUS || "1",
    "--memory",
    process.env.EVAL_SANDBOX_MEMORY || "1g",
    "--pids-limit",
    "256",
    "--security-opt",
    "no-new-privileges",
    "-e",
    "NODE_ENV=test",
    "-e",
    "NO_COLOR=1",
  ];
  if (options?.hiddenDir) {
    const target = options.hiddenMountPath || "/tmp/ergo-hidden";
    args.push(
      "-v",
      `${options.hiddenDir}:${target}:ro`,
      "-e",
      `AGENT_HIDDEN_DIR=${target}`,
    );
  }
  args.push(
    "-v",
    `${workspace}:/workspace`,
    "-w",
    "/workspace",
    image,
    "sh",
    "-lc",
    command,
  );

  try {
    const result = await execFileAsync("docker", args, {
      timeout: timeoutMs,
      maxBuffer: 2_000_000,
    });
    return {
      command,
      exitCode: 0,
      stdout: result.stdout.slice(-30_000),
      stderr: result.stderr.slice(-15_000),
      durationMs: Math.round(performance.now() - startedAt),
      timedOut: false,
    };
  } catch (error) {
    const failure = error as Error & {
      code?: number | string;
      signal?: string;
      stdout?: string;
      stderr?: string;
      killed?: boolean;
    };
    if (failure.killed || failure.signal === "SIGTERM") {
      try {
        await execFileAsync("docker", ["rm", "-f", name], { timeout: 5_000 });
      } catch {}
    }
    return {
      command,
      exitCode: typeof failure.code === "number" ? failure.code : 1,
      stdout: (failure.stdout || "").slice(-30_000),
      stderr: (failure.stderr || failure.message || "").slice(-15_000),
      durationMs: Math.round(performance.now() - startedAt),
      timedOut: Boolean(failure.killed || failure.signal === "SIGTERM"),
    };
  }
}

export async function removeRunWorkspace(runRoot: string) {
  if (!runRoot.startsWith(AGENT_ROOT)) throw new Error("Invalid run workspace path");
  await rm(runRoot, { recursive: true, force: true });
}
