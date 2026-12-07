function parse(version) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(version);
  if (!match) throw new TypeError(`Invalid version: ${version}`);
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

function compare(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  if (a.patch !== b.patch) return a.patch - b.patch;
  if (!a.prerelease.length && !b.prerelease.length) return 0;
  if (!a.prerelease.length) return 1;
  if (!b.prerelease.length) return -1;
  const length = Math.max(a.prerelease.length, b.prerelease.length);
  for (let i = 0; i < length; i++) {
    if (a.prerelease[i] === undefined) return -1;
    if (b.prerelease[i] === undefined) return 1;
    if (a.prerelease[i] === b.prerelease[i]) continue;
    const an = /^\d+$/.test(a.prerelease[i]);
    const bn = /^\d+$/.test(b.prerelease[i]);
    if (an && bn) return Number(a.prerelease[i]) - Number(b.prerelease[i]);
    if (an) return -1;
    if (bn) return 1;
    return a.prerelease[i] < b.prerelease[i] ? -1 : 1;
  }
  return 0;
}

function satisfies(version, range) {
  const parsed = parse(version);
  const trimmed = range.trim();
  if (!trimmed || trimmed === "*") return true;
  const alternatives = trimmed.split("||").map((part) => part.trim());
  return alternatives.some((alternative) => {
    if (!alternative || alternative === "*") return true;
    return alternative.split(/\s+/).every((part) => {
      const match = /^(>=|<=|>|<|=)?\s*(.+)$/.exec(part);
      const target = parse(match[2]);
      const cmp = compare(parsed, target);
      if (match[1] === ">=") return cmp >= 0;
      if (match[1] === "<=") return cmp <= 0;
      if (match[1] === ">") return cmp > 0;
      if (match[1] === "<") return cmp < 0;
      return cmp === 0;
    });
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
