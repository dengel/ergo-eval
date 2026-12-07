const test = require("node:test");
const assert = require("node:assert/strict");
const { tokenize, parse, evaluate } = require("../src/expression.js");

test("handles decimals, exponents and escapes", () => {
  assert.equal(evaluate("1.5e2 + .5"), 150.5);
  assert.equal(evaluate('"a\n" + "b"'), "a\nb");
});

test("supports all comparison and equality semantics", () => {
  assert.equal(evaluate("1 < 2 == true"), true);
  assert.equal(evaluate("1 == '1'"), false);
  assert.equal(evaluate("null == null"), true);
});

test("short-circuits logical operators", () => {
  assert.equal(evaluate("false && missing"), false);
  assert.equal(evaluate("true || missing"), true);
  assert.equal(evaluate("0 || 5"), 5);
});

test("short-circuits ternary", () => {
  assert.equal(evaluate("true ? 1 : missing"), 1);
  assert.equal(evaluate("false ? missing : 2"), 2);
});

test("supports safe member access and method calls", () => {
  const context = {
    user: { name: "Ada", greet(prefix) { return `${prefix} ${this.name}`; } },
    math: { add(a, b) { return a + b; } },
  };
  assert.equal(evaluate('user.greet("Hi")', context), "Hi Ada");
  assert.equal(evaluate("math.add(2, 3)", context), 5);
});

test("does not expose global eval or Function", () => {
  assert.throws(() => evaluate('Function("return 1")()'), ReferenceError);
});

test("throws correct error classes", () => {
  assert.throws(() => evaluate("1 / 0"), RangeError);
  assert.throws(() => evaluate("1 % 0"), RangeError);
  assert.throws(() => evaluate("missing"), ReferenceError);
  assert.throws(() => evaluate("user.name", { user: null }), TypeError);
  assert.throws(() => evaluate("1 +"), SyntaxError);
});

test("parses right-associative ternary", () => {
  assert.equal(evaluate("false ? 1 : true ? 2 : 3"), 2);
  assert.equal(parse("a ? b : c").type, "conditional");
});
