const test = require("node:test");
const assert = require("node:assert/strict");
const { debounce } = require("../src/debounce.js");

test("invokes once after the wait", async () => {
  let calls = 0;
  const fn = debounce(() => { calls += 1; }, 20);
  fn(); fn(); fn();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(calls, 1);
});

test("passes latest arguments", async () => {
  let value;
  const fn = debounce((next) => { value = next; }, 10);
  fn(1); fn(2);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(value, 2);
});
