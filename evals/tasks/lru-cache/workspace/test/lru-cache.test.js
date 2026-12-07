const test = require("node:test");
const assert = require("node:assert/strict");
const { LRUCache } = require("../src/lru-cache.js");

test("stores and retrieves values", () => {
  const cache = new LRUCache(2);
  cache.set("a", 1);
  assert.equal(cache.get("a"), 1);
});

test("evicts the least recently used item", () => {
  const cache = new LRUCache(2);
  cache.set("a", 1);
  cache.set("b", 2);
  cache.get("a");
  cache.set("c", 3);
  assert.equal(cache.has("a"), true);
  assert.equal(cache.has("b"), false);
});

test("expires entries", () => {
  let now = 0;
  const cache = new LRUCache(2, { now: () => now });
  cache.set("a", 1, 10);
  now = 11;
  assert.equal(cache.get("a"), undefined);
});
