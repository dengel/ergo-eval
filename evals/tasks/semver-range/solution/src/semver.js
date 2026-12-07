const IDENT = "(?:0|[1-9]\\d*)";
const VERSION_RE = new RegExp(`^${IDENT}\\.${IDENT}\\.${IDENT}(?:-([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?(?:\\+([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?$`);

function parse(version) {
  if (typeof version !== "string") throw new TypeError("Version must be a string");
  const match = VERSION_RE.exec(version);
  if (!match) throw new TypeError(`Invalid version: ${version}`);
  const [major, minor, patch] = match[0].split("-")[0].split("+")[0].split(".").map(Number);
  const prerelease = match[1] ? match[1].split(".") : [];
  for (const id of prerelease) {
    if (/^\d+$/.test(id) && id.length > 1 && id.startsWith("0")) {
      throw new TypeError(`Invalid numeric prerelease identifier: ${id}`);
    }
  }
  return { major, minor, patch, prerelease };
}

function compare(a, b) {
  for (const key of ["major", "minor", "patch"]) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  if (!a.prerelease.length && !b.prerelease.length) return 0;
  if (!a.prerelease.length) return 1;
  if (!b.prerelease.length) return -1;
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < length; i++) {
    const left = a.prerelease[i];
    const right = b.prerelease[i];
    if (left === undefined) return -1;
    if (right === undefined) return 1;
    if (left === right) continue;
    const ln = /^\d+$/.test(left);
    const rn = /^\d+$/.test(right);
    if (ln && rn) return Number(left) - Number(right);
    if (ln !== rn) return ln ? -1 : 1;
    return left < right ? -1 : 1;
  }
  return 0;
}

function comparator(version, operator) {
  const cmp = compare(version.parsed, version.target);
  if (operator === ">=") return cmp >= 0;
  if (operator === "<=") return cmp <= 0;
  if (operator === ">") return cmp > 0;
  if (operator === "<") return cmp < 0;
  return cmp === 0;
}

function parsePartial(text) {
  const match = /^(\d+|x|X|\*)(?:\.(\d+|x|X|\*))?(?:\.(\d+|x|X|\*))?(?:-([0-9A-Za-z.-]+))?$/.exec(text);
  if (!match) throw new TypeError(`Invalid range: ${text}`);
  const nums = [match[1], match[2], match[3]];
  if (nums.some((part) => part && /^\d+$/.test(part) && part.length > 1 && part.startsWith("0"))) {
    throw new TypeError(`Invalid range: ${text}`);
  }
  const wildcard = nums.findIndex((part) => part === undefined || /^(x|X|\*)$/.test(part));
  return {
    parts: nums,
    wildcard: wildcard === -1 ? 3 : wildcard,
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

function expandSimple(token) {
  if (token === "*" || /^x$/i.test(token)) return [];
  let operator = "";
  let rest = token;
  if (/^(>=|<=|>|<|=|\^|~)/.test(token)) {
    if (token.startsWith(">=") || token.startsWith("<=")) {
      operator = token.slice(0, 2);
      rest = token.slice(2);
    } else {
      operator = token[0];
      rest = token.slice(1);
    }
  }
  const partial = parsePartial(rest);
  const [major, minor, patch] = partial.parts;
  const explicit = (index) => partial.parts[index] !== undefined && !/^(x|X|\*)$/.test(partial.parts[index]);
  const versionAt = (a, b, c, pre = []) => ({ parsed: { major: a, minor: b, patch: c, prerelease: pre } });
  const lower = versionAt(explicit(0) ? Number(major) : 0, explicit(1) ? Number(minor) : 0, explicit(2) ? Number(patch) : 0, partial.prerelease);
  const makeComparator = (op, target) => ({ op, target: target.parsed });

  if (operator === "^" || operator === "~") {
    const upper = { major: 0, minor: 0, patch: 0, prerelease: [] };
    if (operator === "~") {
      if (partial.wildcard <= 1) return [{ op: ">=", target: lower.parsed }, { op: "<", target: { major: Number(major), minor: explicit(1) ? Number(minor) + 1 : 0, patch: 0, prerelease: [] } }];
      upper.major = Number(major);
      upper.minor = Number(minor) + 1;
    } else if (partial.wildcard === 0) {
      return [{ op: ">=", target: lower.parsed }, { op: "<", target: { major: Number(major) + 1, minor: 0, patch: 0, prerelease: [] } }];
    } else if (partial.wildcard === 1) {
      return [{ op: ">=", target: lower.parsed }, { op: "<", target: { major: Number(major) + 1, minor: 0, patch: 0, prerelease: [] } }];
    } else if (Number(major) > 0) {
      upper.major = Number(major) + 1;
    } else if (Number(minor) > 0) {
      upper.minor = Number(minor) + 1;
    } else {
      upper.patch = Number(patch) + 1;
    }
    return [{ op: ">=", target: lower.parsed }, { op: "<", target: upper }];
  }

  if (partial.wildcard < 3 && !operator) {
    if (partial.wildcard === 0) {
      return [{ op: ">=", target: { major: 0, minor: 0, patch: 0, prerelease: [] } }];
    }
    const upper = partial.wildcard === 1
      ? { major: Number(major) + 1, minor: 0, patch: 0, prerelease: [] }
      : { major: Number(major), minor: Number(minor) + 1, patch: 0, prerelease: [] };
    return [{ op: ">=", target: lower.parsed }, { op: "<", target: upper }];
  }

  if (operator === ">" || operator === "<" || operator === ">=" || operator === "<=") {
    if (partial.wildcard === 0) return operator === ">=" ? [{ op: ">=", target: { major: 0, minor: 0, patch: 0, prerelease: [] } }] : [{ op: "<", target: { major: 0, minor: 0, patch: 0, prerelease: [] } }];
    if (partial.wildcard === 1) {
      const upper = { major: Number(major) + 1, minor: 0, patch: 0, prerelease: [] };
      if (operator === ">=") return [{ op: ">=", target: lower.parsed }];
      if (operator === ">") return [{ op: ">=", target: upper }];
      if (operator === "<=") return [{ op: "<", target: upper }];
      return [{ op: "<", target: { major: Number(major), minor: 0, patch: 0, prerelease: [] } }];
    }
    if (partial.wildcard === 2) {
      const upper = { major: Number(major), minor: Number(minor) + 1, patch: 0, prerelease: [] };
      if (operator === ">=") return [{ op: ">=", target: lower.parsed }];
      if (operator === ">") return [{ op: ">=", target: upper }];
      if (operator === "<=") return [{ op: "<", target: upper }];
      return [{ op: "<", target: { major: Number(major), minor: Number(minor), patch: 0, prerelease: [] } }];
    }
  }

  return [{ op: operator || "=", target: lower.parsed }];
}

function expandRange(range) {
  const trimmed = range.trim();
  if (!trimmed) return [[{ op: ">=", target: { major: 0, minor: 0, patch: 0, prerelease: [] } }]];
  return trimmed.split("||").map((alternative) => {
    const hyphen = /^\s*(\S+)\s+-\s+(\S+)\s*$/.exec(alternative.trim());
    if (hyphen) {
      const from = parsePartial(hyphen[1]);
      const to = parsePartial(hyphen[2]);
      const lower = { major: Number(from.parts[0] || 0), minor: Number(from.parts[1] || 0), patch: Number(from.parts[2] || 0), prerelease: from.prerelease };
      const comparators = [{ op: ">=", target: lower }];
      if (to.wildcard === 0) return comparators;
      if (to.wildcard === 1) comparators.push({ op: "<", target: { major: Number(to.parts[0]) + 1, minor: 0, patch: 0, prerelease: [] } });
      else if (to.wildcard === 2) comparators.push({ op: "<", target: { major: Number(to.parts[0]), minor: Number(to.parts[1]) + 1, patch: 0, prerelease: [] } });
      else comparators.push({ op: "<=", target: { major: Number(to.parts[0]), minor: Number(to.parts[1]), patch: Number(to.parts[2]), prerelease: to.prerelease } });
      return comparators;
    }
    const tokens = alternative.trim().split(/\s+/).filter(Boolean);
    return tokens.flatMap(expandSimple);
  });
}

function satisfies(version, range) {
  const parsed = parse(version);
  const alternatives = expandRange(range);
  return alternatives.some((comparators) => {
    const allowedPrerelease = comparators.some((item) =>
      item.target.prerelease.length > 0 &&
      item.target.major === parsed.major &&
      item.target.minor === parsed.minor &&
      item.target.patch === parsed.patch
    );
    if (parsed.prerelease.length && !allowedPrerelease) return false;
    return comparators.every((item) => comparator({ parsed, target: item.target }, item.op));
  });
}

function maxSatisfying(versions, range) {
  let best = null;
  let bestParsed = null;
  for (const version of versions) {
    if (!satisfies(version, range)) continue;
    const parsed = parse(version);
    if (!bestParsed || compare(parsed, bestParsed) > 0) {
      best = version;
      bestParsed = parsed;
    }
  }
  return best;
}

module.exports = { parse, satisfies, maxSatisfying };
