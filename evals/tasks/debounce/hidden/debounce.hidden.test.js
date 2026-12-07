const test = require("node:test");
const assert = require("node:assert/strict");
const { debounce } = require("../src/debounce.js");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("supports leading and trailing calls", async () => {
  const calls = [];
  const fn = debounce((value) => calls.push(value), 25, { leading: true });
  fn(1); fn(2); fn(3);
  assert.deepEqual(calls, [1]);
  await sleep(50);
  assert.deepEqual(calls, [1, 3]);
});

test("preserves receiver", async () => {
  const object = {
    value: 42,
    method: debounce(function () { return this.value; }, 5),
  };
  object.method();
  await sleep(20);
  assert.equal(object.method(), 42);
});

test("cancel prevents pending invocation", async () => {
  let calls = 0;
  const fn = debounce(() => { calls += 1; }, 20);
  fn();
  assert.equal(fn.pending(), true);
  fn.cancel();
  assert.equal(fn.pending(), false);
  await sleep(40);
  assert.equal(calls, 0);
});

test("flush invokes pending call immediately", async () => {
  let calls = 0;
  const fn = debounce(() => { calls += 1; return "result"; }, 100);
  fn();
  assert.equal(fn.flush(), "result");
  assert.equal(calls, 1);
  assert.equal(fn.pending(), false);
  await sleep(120);
  assert.equal(calls, 1);
});

test("maxWait bounds repeated calls", async () => {
  const calls = [];
  const fn = debounce((value) => calls.push(value), 30, { maxWait: 70 });
  const started = Date.now();
  const timer = setInterval(() => fn(Date.now() - started), 10);
  await sleep(130);
  clearInterval(timer);
  await sleep(60);
  assert.ok(calls.length >= 1);
  assert.ok(calls[0] <= 100, `first call at ${calls[0]}`);
});

test("leading only does not create trailing call", async () => {
  const calls = [];
  const fn = debounce((value) => calls.push(value), 20, { leading: true, trailing: false });
  fn(1); fn(2);
  assert.deepEqual(calls, [1]);
  assert.equal(fn.pending(), false);
  await sleep(40);
  assert.deepEqual(calls, [1]);
});
