const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, satisfies, maxSatisfying } = require("../src/semver.js");

test("rejects malformed and leading-zero versions", () => {
  for (const version of ["1.2", "01.2.3", "1.2.3.4", "1.2.x", "1.2.3-01", ""]) {
    assert.throws(() => parse(version), TypeError, version);
  }
});

test("compares prerelease precedence", () => {
  assert.equal(satisfies("1.0.0-alpha.10", ">1.0.0-alpha.2"), true);
  assert.equal(satisfies("1.0.0-alpha.2", ">1.0.0-alpha.10"), false);
  assert.equal(satisfies("1.0.0-alpha", "<1.0.0-alpha.1"), true);
  assert.equal(satisfies("1.0.0-alpha.1", "<1.0.0-alpha.beta"), true);
});

test("release outranks prerelease and build metadata is ignored", () => {
  assert.equal(satisfies("1.0.0", ">1.0.0-rc.1"), true);
  assert.equal(satisfies("1.0.0+build.5", "1.0.0"), true);
});

test("handles caret zero-major boundaries", () => {
  assert.equal(satisfies("0.2.9", "^0.2.3"), true);
  assert.equal(satisfies("0.3.0", "^0.2.3"), false);
  assert.equal(satisfies("0.0.3", "^0.0.3"), true);
  assert.equal(satisfies("0.0.4", "^0.0.3"), false);
});

test("handles partial, wildcard and hyphen ranges", () => {
  assert.equal(satisfies("1.9.0", "1.x"), true);
  assert.equal(satisfies("2.0.0", "1.x"), false);
  assert.equal(satisfies("1.5.0", "1"), true);
  assert.equal(satisfies("2.3.4", "1.2.3 - 2.3.4"), true);
  assert.equal(satisfies("2.3.5", "1.2.3 - 2.3.4"), false);
  assert.equal(satisfies("1.8.0", "1.2 - 2.3"), true);
  assert.equal(satisfies("2.4.0", "1.2 - 2.3"), false);
});

test("enforces prerelease range semantics", () => {
  assert.equal(satisfies("1.2.3-beta", "*"), false);
  assert.equal(satisfies("1.2.3-beta", ">=1.2.3-alpha"), true);
  assert.equal(satisfies("1.2.4-beta", ">=1.2.3-alpha"), false);
});

test("max satisfying returns original string and handles prerelease", () => {
  assert.equal(maxSatisfying(["1.0.0", "1.2.0", "1.2.1-beta"], "^1.0.0"), "1.2.0");
  assert.equal(maxSatisfying(["1.2.1-beta", "1.2.0"], ">=1.2.1-alpha"), "1.2.1-beta");
  assert.equal(maxSatisfying(["2.0.0"], "^1.0.0"), null);
});
