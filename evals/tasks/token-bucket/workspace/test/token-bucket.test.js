const test = require("node:test");
const assert = require("node:assert/strict");
const { TokenBucket } = require("../src/token-bucket.js");

test("starts full and removes available tokens", () => {
  const bucket = new TokenBucket(5, 1);
  assert.equal(bucket.available, 5);
  assert.equal(bucket.tryRemove(3), true);
  assert.equal(bucket.tryRemove(3), false);
});

test("refills over time", async () => {
  let now = 0;
  const timers = [];
  const bucket = new TokenBucket(5, 10, {
    now: () => now,
    setTimeout: (fn, ms) => { timers.push({ fn, due: now + ms }); return timers.length; },
    clearTimeout: () => {},
  });
  bucket.tryRemove(5);
  now = 500;
  assert.equal(bucket.available, 5);
});

test("waits for enough tokens", async () => {
  const bucket = new TokenBucket(1, 100);
  bucket.tryRemove(1);
  const started = Date.now();
  await bucket.remove(1);
  assert.ok(Date.now() - started < 500);
});
