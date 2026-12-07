const test = require("node:test");
const assert = require("node:assert/strict");
const { tokenize, parse, evaluate } = require("../src/expression.js");

test("tokenizes numbers", () => {
  assert.deepEqual(tokenize("1 + 2").map((token) => token.type), ["number", "+", "number", "eof"]);
});

test("evaluates precedence and parentheses", () => {
  assert.equal(evaluate("1 + 2 * 3"), 7);
  assert.equal(evaluate("(1 + 2) * 3"), 9);
});

test("uses context", () => {
  assert.equal(evaluate("a + 1", { a: 2 }), 3);
});
