function isPlainObject(value) {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function clone(value, seen = new Map()) {
  if (value === null || typeof value !== "object") return value;
  if (seen.has(value)) return seen.get(value);
  if (Array.isArray(value)) {
    const output = [];
    seen.set(value, output);
    for (const item of value) output.push(clone(item, seen));
    return output;
  }
  if (isPlainObject(value)) {
    const output = {};
    seen.set(value, output);
    for (const [key, item] of Object.entries(value)) {
      if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
      Object.defineProperty(output, key, {
        value: clone(item, seen),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
    return output;
  }
  return value;
}

function decodePointer(path) {
  if (typeof path !== "string") throw new Error("Path must be a string");
  if (path === "") return [];
  if (!path.startsWith("/")) throw new Error("Invalid JSON pointer");
  return path.slice(1).split("/").map((part) => {
    if (/~(?:[^01]|$)/.test(part)) throw new Error("Invalid pointer escape");
    return part.replace(/~1/g, "/").replace(/~0/g, "~");
  });
}

function arrayIndex(part, length, allowEnd = false) {
  if (part === "-" && allowEnd) return length;
  if (!/^(0|[1-9]\d*)$/.test(part)) throw new Error("Invalid array index");
  const index = Number(part);
  if (index > length || (!allowEnd && index === length)) throw new Error("Array index out of bounds");
  return index;
}

function getAt(document, parts) {
  let current = document;
  for (const part of parts) {
    if (Array.isArray(current)) current = current[arrayIndex(part, current.length)];
    else if (isPlainObject(current)) {
      if (!Object.prototype.hasOwnProperty.call(current, part)) throw new Error(`Missing path: ${part}`);
      current = current[part];
    } else throw new Error("Cannot traverse value");
  }
  return current;
}

function addAt(document, parts, value) {
  if (!parts.length) return clone(value);
  const parent = getAt(document, parts.slice(0, -1));
  const key = parts[parts.length - 1];
  if (Array.isArray(parent)) parent.splice(arrayIndex(key, parent.length, true), 0, clone(value));
  else if (isPlainObject(parent)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") throw new Error("Unsafe key");
    parent[key] = clone(value);
  } else throw new Error("Cannot add to value");
  return document;
}

function removeAt(document, parts) {
  if (!parts.length) return undefined;
  const parent = getAt(document, parts.slice(0, -1));
  const key = parts[parts.length - 1];
  if (Array.isArray(parent)) parent.splice(arrayIndex(key, parent.length), 1);
  else if (isPlainObject(parent)) {
    if (!Object.prototype.hasOwnProperty.call(parent, key)) throw new Error(`Missing path: ${key}`);
    delete parent[key];
  } else throw new Error("Cannot remove from value");
  return document;
}

function replaceAt(document, parts, value) {
  if (!parts.length) return clone(value);
  const parent = getAt(document, parts.slice(0, -1));
  const key = parts[parts.length - 1];
  if (Array.isArray(parent)) parent[arrayIndex(key, parent.length)] = clone(value);
  else if (isPlainObject(parent)) {
    if (!Object.prototype.hasOwnProperty.call(parent, key)) throw new Error(`Missing path: ${key}`);
    parent[key] = clone(value);
  } else throw new Error("Cannot replace in value");
  return document;
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => deepEqual(item, b[index]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const aKeys = Object.keys(a);
    const bKeys = Object.keys(b);
    if (aKeys.length !== bKeys.length) return false;
    return aKeys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && deepEqual(a[key], b[key]));
  }
  return false;
}

function applyPatch(document, operations) {
  if (!Array.isArray(operations)) throw new TypeError("operations must be an array");
  let result = clone(document);
  for (const operation of operations) {
    if (!operation || typeof operation.op !== "string") throw new Error("Invalid operation");
    const parts = decodePointer(operation.path);
    if (operation.op === "add") result = addAt(result, parts, operation.value);
    else if (operation.op === "remove") result = removeAt(result, parts);
    else if (operation.op === "replace") result = replaceAt(result, parts, operation.value);
    else if (operation.op === "test") {
      if (!deepEqual(getAt(result, parts), operation.value)) throw new Error("test operation failed");
    } else if (operation.op === "copy") {
      const value = getAt(result, decodePointer(operation.from));
      result = addAt(result, parts, clone(value));
    } else if (operation.op === "move") {
      const from = decodePointer(operation.from);
      const fromText = `/${from.join("/")}`;
      const pathText = `/${parts.join("/")}`;
      if (pathText.startsWith(`${fromText}/`)) throw new Error("Cannot move a value into itself");
      const value = getAt(result, from);
      result = removeAt(result, from);
      result = addAt(result, parts, value);
    } else throw new Error(`Unsupported operation: ${operation.op}`);
  }
  return result;
}

function merge(target, source) {
  if (Array.isArray(source) || !isPlainObject(source)) return clone(source);
  const output = isPlainObject(target) ? clone(target) : {};
  for (const [key, value] of Object.entries(source)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    if (value === undefined) delete output[key];
    else if (isPlainObject(value)) output[key] = merge(output[key], value);
    else output[key] = clone(value);
  }
  return output;
}

module.exports = { applyPatch, merge };
