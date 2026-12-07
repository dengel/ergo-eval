const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { retry } = require(path.join(process.cwd(), "src", "retry.js"));

test("does not call the operation when already aborted", async () => {
  const controller = new AbortController();
  const reason = new Error("cancelled before start");
  controller.abort(reason);
  let calls = 0;

  await assert.rejects(
    retry(
      async () => {
        calls += 1;
        return "unexpected";
      },
      { signal: controller.signal },
    ),
    (error) => error === reason,
  );
  assert.equal(calls, 0);
});

test("aborts during a retry delay without another attempt", async () => {
  const controller = new AbortController();
  const reason = new Error("stop waiting");
  let calls = 0;
  const startedAt = Date.now();

  const pending = retry(
    async () => {
      calls += 1;
      throw new Error("try again");
    },
    { retries: 3, delayMs: 1_000, signal: controller.signal },
  );
  setTimeout(() => controller.abort(reason), 30);

  await assert.rejects(pending, (error) => error === reason);
  assert.equal(calls, 1);
  assert.ok(Date.now() - startedAt < 500, "abort should interrupt the delay");
});

test("stops immediately when onRetry throws", async () => {
  const callbackError = new Error("callback failed");
  let calls = 0;

  await assert.rejects(
    retry(
      async () => {
        calls += 1;
        throw new Error("operation failed");
      },
      {
        retries: 5,
        delayMs: 1,
        onRetry: () => {
          throw callbackError;
        },
      },
    ),
    (error) => error === callbackError,
  );
  assert.equal(calls, 1);
});

test("supports a native AbortError when the signal has no reason", async () => {
  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    retry(async () => "unexpected", { signal: controller.signal }),
    (error) => error?.name === "AbortError",
  );
});
