function parse(text, options = {}) {
  const delimiter = options.delimiter || ",";
  const lines = String(text).split(/\r?\n/);
  if (lines[lines.length - 1] === "") lines.pop();
  const rows = lines.map((line) => line.split(delimiter));
  if (options.skipEmptyLines) {
    return rows.filter((row) => !(row.length === 1 && row[0] === ""));
  }
  if (options.columns) {
    const headers = rows.shift() || [];
    return rows.map((row) => {
      const object = {};
      headers.forEach((header, index) => { object[header] = row[index]; });
      return object;
    });
  }
  return rows;
}

function stringify(rows, options = {}) {
  const delimiter = options.delimiter || ",";
  const lines = [];
  let columns = options.columns;
  if (!columns && rows.length && !Array.isArray(rows[0])) {
    columns = [];
    for (const row of rows) {
      for (const key of Object.keys(row)) {
        if (!columns.includes(key)) columns.push(key);
      }
    }
  }
  for (const row of rows) {
    const values = columns ? columns.map((key) => row[key]) : row;
    lines.push(values.map((value) => value == null ? "" : String(value)).join(delimiter));
  }
  return lines.join("\n") + (options.trailingNewline === false ? "" : "\n");
}

module.exports = { parse, stringify };
