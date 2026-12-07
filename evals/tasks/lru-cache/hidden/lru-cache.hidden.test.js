const test = require("node:test");
const assert = require("node:assert/strict");
const { LRUCache } = require("../src/lru-cache.js");

test("validates capacity", () => {
  assert.throws(() => new LRUCache(-1), RangeError);
  assert.throws(() => new LRUCache(1.5), RangeError);
});

test("expired entries do not cause live eviction", () => {
  let now = 0;
  const cache = new LRUCache(2, { now: () => now });
  cache.set("a", 1, 5);
  cache.set("b", 2);
  now = 6;
  cache.set("c", 3);
  assert.equal(cache.has("a"), false);
  assert.equal(cache.has("b"), true);
  assert.equal(cache.has("c"), true);
});

test("has does not refresh recency but get does", () => {
  const cache = new LRUCache(2);
  cache.set("a", 1);
  cache.set("b", 2);
  cache.has("a");
  cache.set("c", 3);
  assert.equal(cache.has("a"), false);
  assert.equal(cache.has("b"), true);
});

test("expired keys do not count toward size", () => {
  let now = 0;
  const cache = new LRUCache(3, { now: () => now });
  cache.set("a", 1, 5);
  cache.set("b", 2);
  now = 10;
  assert.equal(cache.size, 1);
  assert.equal(cache.size, 1);
});

test("capacity zero stores nothing", () => {
  const cache = new LRUCache(0);
  cache.set("a", 1);
  assert.equal(cache.size, 0);
  assert.equal(cache.get("a"), undefined);
});

test("updating a key preserves capacity and refreshes recency", () => {
  const cache = new LRUCache(2);
  cache.set("a", 1);
  cache.set("b", 2);
  cache.set("a", 3);
  cache.set("c", 4);
  assert.equal(cache.has("a"), true);
  assert.equal(cache.has("b"), false);
  assert.equal(cache.get("a"), 3);
});
