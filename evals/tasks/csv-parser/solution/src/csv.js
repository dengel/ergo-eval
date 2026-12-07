function parse(text, options = {}) {
  const input = String(text);
  const delimiter = options.delimiter || ",";
  if (delimiter.length !== 1) throw new TypeError("delimiter must be one character");
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  let fieldWasQuoted = false;
  let index = 0;

  const endField = () => {
    row.push(field);
    field = "";
    fieldWasQuoted = false;
  };
  const endRow = () => {
    endField();
    if (!(options.skipEmptyLines && row.length === 1 && row[0] === "")) rows.push(row);
    row = [];
  };

  while (index < input.length) {
    const char = input[index];
    if (quoted) {
      if (char === '"') {
        if (input[index + 1] === '"') {
          field += '"';
          index += 2;
        } else {
          quoted = false;
          index += 1;
        }
      } else {
        field += char;
        index += 1;
      }
      continue;
    }
    if (char === '"' && field === "" && !fieldWasQuoted) {
      quoted = true;
      fieldWasQuoted = true;
      index += 1;
    } else if (char === delimiter) {
      endField();
      index += 1;
    } else if (char === "\n") {
      endRow();
      index += 1;
    } else if (char === "\r") {
      if (input[index + 1] === "\n") index += 1;
      endRow();
      index += 1;
    } else {
      field += char;
      index += 1;
    }
  }
  if (quoted) throw new SyntaxError("Unterminated quoted field");
  if (field.length || row.length || (input && !/[\r\n]$/.test(input))) endRow();
  if (options.columns) {
    const headers = rows.shift() || [];
    return rows.map((values) => {
      const object = {};
      headers.forEach((header, index) => {
        object[header] = values[index];
      });
      return object;
    });
  }
  return rows;
}

function encode(value, delimiter) {
  const text = value == null ? "" : String(value);
  return text.includes(delimiter) || text.includes('"') || /[\r\n]/.test(text)
    ? `"${text.replace(/"/g, '""')}"`
    : text;
}

function stringify(rows, options = {}) {
  const delimiter = options.delimiter || ",";
  if (delimiter.length !== 1) throw new TypeError("delimiter must be one character");
  let columns = options.columns;
  if (!columns && rows.length && !Array.isArray(rows[0])) {
    columns = [];
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (!columns.includes(key)) columns.push(key);
      }
    }
  }
  const lines = [];
  if (columns) lines.push(columns.map((column) => encode(column, delimiter)).join(delimiter));
  for (const row of rows) {
    const values = columns ? columns.map((key) => row[key]) : row;
    lines.push(values.map((value) => encode(value, delimiter)).join(delimiter));
  }
  const body = lines.join("\n");
  return options.trailingNewline === false ? body : body + "\n";
}

module.exports = { parse, stringify };
