const test = require("node:test");
const assert = require("node:assert/strict");
const { TokenBucket } = require("../src/token-bucket.js");

function fakeClock(rate = 10) {
  let now = 0;
  let nextId = 1;
  let timers = [];
  const api = {
    now: () => now,
    setTimeout(fn, ms) {
      const timer = { id: nextId++, fn, due: now + ms };
      timers.push(timer);
      return timer.id;
    },
    clearTimeout(id) {
      timers = timers.filter((timer) => timer.id !== id);
    },
    async advance(ms) {
      const target = now + ms;
      while (true) {
        timers.sort((a, b) => a.due - b.due);
        const timer = timers[0];
        if (!timer || timer.due > target) break;
        now = timer.due;
        timers.shift();
        timer.fn();
        await Promise.resolve();
      }
      now = target;
      await Promise.resolve();
    },
    pending: () => timers.length,
  };
  return api;
}

test("validates amounts", () => {
  const bucket = new TokenBucket(2, 1);
  for (const amount of [0, -1, Infinity, NaN]) {
    assert.throws(() => bucket.tryRemove(amount), RangeError);
  }
});

test("serves concurrent waiters in FIFO order", async () => {
  const clock = fakeClock(1);
  const bucket = new TokenBucket(1, 1, clock);
  bucket.tryRemove(1);
  const order = [];
  const a = bucket.remove(1).then(() => order.push("a"));
  const b = bucket.remove(1).then(() => order.push("b"));
  await clock.advance(1000);
  await a;
  assert.deepEqual(order, ["a"]);
  await clock.advance(1000);
  await b;
  assert.deepEqual(order, ["a", "b"]);
});

test("abort rejects promptly without consuming tokens", async () => {
  const clock = fakeClock(1);
  const bucket = new TokenBucket(1, 1, clock);
  bucket.tryRemove(1);
  const controller = new AbortController();
  const reason = new Error("cancel");
  const waiting = bucket.remove(1, { signal: controller.signal });
  controller.abort(reason);
  await assert.rejects(waiting, (error) => error === reason);
  await clock.advance(2000);
  assert.equal(bucket.available, 1);
});

test("already aborted request does not queue", async () => {
  const clock = fakeClock(1);
  const bucket = new TokenBucket(1, 1, clock);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(bucket.remove(1, { signal: controller.signal }), (error) => error.name === "AbortError");
  assert.equal(clock.pending(), 0);
});

test("refund caps at capacity and can satisfy a waiter", async () => {
  const clock = fakeClock(1);
  const bucket = new TokenBucket(2, 1, clock);
  bucket.tryRemove(2);
  const waiting = bucket.remove(1);
  bucket.refund(1);
  await waiting;
  assert.ok(bucket.available < 1);
});

test("amount above capacity rejects instead of hanging", async () => {
  const bucket = new TokenBucket(1, 1);
  await assert.rejects(bucket.remove(2), RangeError);
});
