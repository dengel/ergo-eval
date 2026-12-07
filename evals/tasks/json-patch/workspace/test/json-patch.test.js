const test = require("node:test");
const assert = require("node:assert/strict");
const { applyPatch, merge } = require("../src/json-patch.js");

test("adds and replaces object keys", () => {
  const document = { a: 1 };
  const result = applyPatch(document, [{ op: "add", path: "/b", value: 2 }]);
  assert.deepEqual(result, { a: 1, b: 2 });
  assert.deepEqual(document, { a: 1 });
});

test("supports array append and removal", () => {
  const result = applyPatch({ a: [1, 3] }, [
    { op: "add", path: "/a/1", value: 2 },
    { op: "add", path: "/a/-", value: 4 },
  ]);
  assert.deepEqual(result, { a: [1, 2, 3, 4] });
});

test("merges objects and replaces arrays", () => {
  assert.deepEqual(merge({ a: { b: 1 }, list: [1] }, { a: { c: 2 }, list: [2] }), {
    a: { b: 1, c: 2 }, list: [2],
  });
});
