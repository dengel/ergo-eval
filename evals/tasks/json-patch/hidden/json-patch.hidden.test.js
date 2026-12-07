const test = require("node:test");
const assert = require("node:assert/strict");
const { applyPatch, merge } = require("../src/json-patch.js");

test("supports root replacement and removal", () => {
  assert.deepEqual(applyPatch({ a: 1 }, [{ op: "replace", path: "", value: [1] }]), [1]);
  assert.equal(applyPatch({ a: 1 }, [{ op: "remove", path: "" }]), undefined);
});

test("decodes JSON pointer escapes", () => {
  const document = { "a/b": { "m~n": 1 } };
  assert.deepEqual(applyPatch(document, [{ op: "replace", path: "/a~1b/m~0n", value: 2 }]), {
    "a/b": { "m~n": 2 },
  });
});

test("requires existing keys and valid indexes", () => {
  assert.throws(() => applyPatch({}, [{ op: "replace", path: "/missing", value: 1 }]));
  assert.throws(() => applyPatch({ a: [] }, [{ op: "remove", path: "/a/0" }]));
  assert.throws(() => applyPatch({ a: [1] }, [{ op: "add", path: "/a/01", value: 2 }]));
  assert.throws(() => applyPatch({ a: [1] }, [{ op: "add", path: "/a/2", value: 2 }]));
});

test("copy and move deep-clone and preserve source", () => {
  const source = { item: { count: 1 }, list: [] };
  const copied = applyPatch(source, [{ op: "copy", from: "/item", path: "/copy" }]);
  assert.deepEqual(copied.copy, { count: 1 });
  assert.notEqual(copied.copy, copied.item);
  const moved = applyPatch(source, [{ op: "move", from: "/item", path: "/list/-" }]);
  assert.deepEqual(moved, { list: [{ count: 1 }] });
  assert.deepEqual(source, { item: { count: 1 }, list: [] });
});

test("test operation compares structure", () => {
  const document = { a: { b: [1, 2] } };
  assert.deepEqual(applyPatch(document, [{ op: "test", path: "/a", value: { b: [1, 2] } }]), document);
  assert.throws(() => applyPatch(document, [{ op: "test", path: "/a", value: { b: [2, 1] } }]));
});

test("merge deletes with undefined and does not mutate", () => {
  const target = { a: { b: 1, c: 2 }, keep: true };
  const source = { a: { b: undefined, d: 3 } };
  const result = merge(target, source);
  assert.deepEqual(result, { a: { c: 2, d: 3 }, keep: true });
  assert.deepEqual(target, { a: { b: 1, c: 2 }, keep: true });
});

test("prototype pollution keys are ignored", () => {
  const result = merge({}, JSON.parse('{"__proto__":{"polluted":true},"safe":1}'));
  assert.deepEqual(result, { safe: 1 });
  assert.equal({}.polluted, undefined);
});
