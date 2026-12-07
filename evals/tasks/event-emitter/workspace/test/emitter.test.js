const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("../src/emitter.js");

test("emits in registration order", () => {
  const emitter = new EventEmitter();
  const calls = [];
  emitter.on("x", () => calls.push(1));
  emitter.on("x", () => calls.push(2));
  assert.equal(emitter.emit("x"), true);
  assert.deepEqual(calls, [1, 2]);
});

test("once only fires once", () => {
  const emitter = new EventEmitter();
  let calls = 0;
  emitter.once("x", () => { calls += 1; });
  emitter.emit("x");
  emitter.emit("x");
  assert.equal(calls, 1);
});
