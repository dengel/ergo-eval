function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function pointer(path) {
  if (path === "") return [];
  if (!path.startsWith("/")) throw new Error("Invalid pointer");
  return path.slice(1).split("/").map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"));
}

function applyPatch(document, operations) {
  let result = clone(document);
  for (const operation of operations) {
    const parts = pointer(operation.path);
    if (!parts.length) {
      if (operation.op === "remove") result = null;
      else if (operation.op === "test") {
        if (JSON.stringify(result) !== JSON.stringify(operation.value)) throw new Error("test failed");
      } else {
        result = clone(operation.value);
      }
      continue;
    }
    let parent = result;
    for (const part of parts.slice(0, -1)) parent = parent[part];
    const key = parts[parts.length - 1];
    if (operation.op === "remove") delete parent[key];
    else if (operation.op === "add" || operation.op === "replace") parent[key] = clone(operation.value);
    else if (operation.op === "test") {
      if (JSON.stringify(parent[key]) !== JSON.stringify(operation.value)) throw new Error("test failed");
    } else if (operation.op === "copy") {
      parent[key] = clone(parent[key]);
    } else if (operation.op === "move") {
      const from = pointer(operation.from);
      let source = result;
      for (const part of from) source = source[part];
      parent[key] = source;
    }
  }
  return result;
}

function merge(target, source) {
  if (!source || typeof source !== "object" || Array.isArray(source)) return clone(source);
  const output = { ...target };
  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) delete output[key];
    else if (value && typeof value === "object" && !Array.isArray(value)) {
      output[key] = merge(output[key] || {}, value);
    } else {
      output[key] = clone(value);
    }
  }
  return output;
}

module.exports = { applyPatch, merge };
