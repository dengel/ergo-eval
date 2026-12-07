const test = require("node:test");
const assert = require("node:assert/strict");
const { parse, stringify } = require("../src/csv.js");

test("parses embedded CRLF newlines and multiline quotes", () => {
  const input = 'name,notes\r\nAda,"line 1\r\nline 2"\r\nGrace,"said ""hi"""\r\n';
  assert.deepEqual(parse(input), [
    ["name", "notes"],
    ["Ada", "line 1\r\nline 2"],
    ["Grace", 'said "hi"'],
  ]);
});

test("preserves trailing empty fields and blank input", () => {
  assert.deepEqual(parse("a,,"), [["a", "", ""]]);
  assert.deepEqual(parse(""), []);
  assert.deepEqual(parse("\n"), [[""]]);
});

test("throws for unterminated quotes", () => {
  assert.throws(() => parse('a,"b'), SyntaxError);
});

test("supports skipEmptyLines without dropping multi-column empty rows", () => {
  assert.deepEqual(parse("a,b\n\n,\n", { skipEmptyLines: true }), [["a", "b"], ["", ""]]);
});

test("supports column objects and duplicate headers", () => {
  assert.deepEqual(parse("a,a,b\n1,2,3\n4\n", { columns: true }), [
    { a: "2", b: "3" },
    { a: undefined, b: undefined },
  ]);
});

test("stringifies objects with union columns and escaping", () => {
  const output = stringify([{ a: "x", b: "line\nbreak" }, { b: "y", c: "z" }]);
  assert.equal(output, 'a,b,c\nx,"line\nbreak",\n,y,z\n');
});

test("honors delimiter and trailingNewline", () => {
  assert.equal(stringify([["a", "b;c"]], { delimiter: ";", trailingNewline: false }), 'a;"b;c"');
  assert.deepEqual(parse("a;b", { delimiter: ";" }), [["a", "b"]]);
});
