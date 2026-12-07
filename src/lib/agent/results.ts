import type { CommandResult } from "./workspace";

export function parseNodeTapResults(output: string) {
  const tests = [...output.matchAll(/^# tests (\d+)$/gm)];
  const passed = [...output.matchAll(/^# pass (\d+)$/gm)];
  const failed = [...output.matchAll(/^# fail (\d+)$/gm)];
  const last = (matches: RegExpMatchArray[]) =>
    matches.length ? Number(matches[matches.length - 1][1]) : 0;
  const testsTotal = last(tests);
  const testsPassed = last(passed);
  const testsFailed = last(failed);
  return {
    testsTotal,
    testsPassed,
    testsFailed,
    passed:
      testsTotal > 0 && testsFailed === 0 && testsPassed === testsTotal,
  };
}

export function summarizeCommand(result: CommandResult) {
  return [
    `$ ${result.command}`,
    `exit_code: ${result.exitCode}${result.timedOut ? " (timed out)" : ""}`,
    result.stdout ? `stdout:\n${result.stdout}` : "",
    result.stderr ? `stderr:\n${result.stderr}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
