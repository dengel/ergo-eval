const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, stringify } = require("../src/csv.js");

test("parses basic rows", () => {
  assert.deepEqual(parse("a,b\n1,2\n"), [["a", "b"], ["1", "2"]]);
});

test("parses quoted fields", () => {
  assert.deepEqual(parse('a,"b,b","c""d"\n'), [["a", "b,b", 'c"d']]);
});

test("stringifies rows", () => {
  assert.equal(stringify([["a", "b,c"]]), 'a,"b,c"\n');
});
