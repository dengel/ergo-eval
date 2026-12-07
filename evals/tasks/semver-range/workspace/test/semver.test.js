const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, satisfies, maxSatisfying } = require("../src/semver.js");

test("parses valid versions", () => {
  assert.deepEqual(parse("1.2.3"), { major: 1, minor: 2, patch: 3, prerelease: [] });
});

test("matches comparators", () => {
  assert.equal(satisfies("1.5.0", ">=1.2.3 <2.0.0"), true);
  assert.equal(satisfies("2.0.0", ">=1.2.3 <2.0.0"), false);
});

test("matches caret and tilde ranges", () => {
  assert.equal(satisfies("1.9.0", "^1.2.3"), true);
  assert.equal(satisfies("1.2.9", "~1.2.3"), true);
  assert.equal(satisfies("1.3.0", "~1.2.3"), false);
});

test("finds max satisfying", () => {
  assert.equal(maxSatisfying(["1.2.0", "1.4.0", "2.0.0"], "^1.2.0"), "1.4.0");
});
