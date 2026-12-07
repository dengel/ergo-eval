const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("../src/emitter.js");

test("listener mutation does not affect current dispatch", () => {
  const emitter = new EventEmitter();
  const calls = [];
  const second = () => calls.push("second");
  emitter.on("x", () => { calls.push("first"); emitter.off("x", second); });
  emitter.on("x", second);
  emitter.emit("x");
  assert.deepEqual(calls, ["first", "second"]);
  emitter.emit("x");
  assert.deepEqual(calls, ["first", "second", "first"]);
});

test("off removes most recent matching original once listener", () => {
  const emitter = new EventEmitter();
  let calls = 0;
  const listener = () => { calls += 1; };
  emitter.once("x", listener);
  emitter.off("x", listener);
  emitter.emit("x");
  assert.equal(calls, 0);
});

test("listeners returns originals while rawListeners returns wrappers", () => {
  const emitter = new EventEmitter();
  const listener = () => {};
  emitter.once("x", listener);
  assert.deepEqual(emitter.listeners("x"), [listener]);
  assert.equal(emitter.rawListeners("x")[0].listener, listener);
  assert.notEqual(emitter.rawListeners("x")[0], listener);
});

test("emitAsync awaits listeners sequentially", async () => {
  const emitter = new EventEmitter();
  const calls = [];
  emitter.on("x", async () => { await new Promise((r) => setTimeout(r, 15)); calls.push(1); });
  emitter.on("x", () => calls.push(2));
  assert.equal(await emitter.emitAsync("x"), true);
  assert.deepEqual(calls, [1, 2]);
});

test("waitFor resolves args and supports timeout", async () => {
  const emitter = new EventEmitter();
  const waiting = emitter.waitFor("value");
  emitter.emit("value", 42);
  assert.equal(await waiting, 42);
  await assert.rejects(emitter.waitFor("none", { timeout: 5 }), (error) => error.name === "TimeoutError");
});

test("waitFor abort rejects and does not leak", async () => {
  const emitter = new EventEmitter();
  const controller = new AbortController();
  const reason = new Error("stop");
  const waiting = emitter.waitFor("x", { signal: controller.signal });
  controller.abort(reason);
  await assert.rejects(waiting, (error) => error === reason);
  emitter.emit("x", 1);
});

test("error event throws when unhandled", () => {
  const emitter = new EventEmitter();
  assert.throws(() => emitter.emit("error", new Error("boom")), /boom/);
  assert.throws(() => emitter.emit("error"), /Unhandled error/);
});
