const test = require("node:test");
const assert = require("node:assert/strict");
const { retry } = require("../src/retry.js");

test("returns the first successful result", async () => {
  const attempts = [];
  const result = await retry(
    async (attempt) => {
      attempts.push(attempt);
      if (attempt < 2) throw new Error("not yet");
      return "ok";
    },
    { retries: 2, delayMs: 1 },
  );

  assert.equal(result, "ok");
  assert.deepEqual(attempts, [0, 1, 2]);
});

test("throws the final operation error after retries are exhausted", async () => {
  let calls = 0;
  const finalError = new Error("final failure");

  await assert.rejects(
    retry(
      async () => {
        calls += 1;
        throw calls === 3 ? finalError : new Error("temporary");
      },
      { retries: 2, delayMs: 1 },
    ),
    (error) => error === finalError,
  );
  assert.equal(calls, 3);
});

test("reports retry number and delay to onRetry", async () => {
  const events = [];
  await assert.rejects(
    retry(
      async () => {
        throw new Error("nope");
      },
      {
        retries: 2,
        delayMs: 7,
        onRetry: (error, retryNumber, delayMs) => {
          events.push([error.message, retryNumber, delayMs]);
        },
      },
    ),
  );

  assert.deepEqual(events, [
    ["nope", 1, 7],
    ["nope", 2, 7],
  ]);
});
