class LRUCache {
  constructor(capacity, options = {}) {
    this.capacity = capacity;
    this.now = options.now || Date.now;
    this.defaultTTL = options.defaultTTL;
    this.entries = new Map();
  }

  _expired(entry) {
    return entry.expiresAt !== null && entry.expiresAt <= this.now();
  }

  get(key) {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (this._expired(entry)) {
      this.entries.delete(key);
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key, value, ttlMs) {
    const ttl = ttlMs === undefined ? this.defaultTTL : ttlMs;
    const expiresAt = ttl === undefined ? null : this.now() + ttl;
    this.entries.delete(key);
    this.entries.set(key, { value, expiresAt });
    while (this.entries.size > this.capacity) {
      const oldest = this.entries.keys().next().value;
      this.entries.delete(oldest);
    }
  }

  has(key) {
    return this.get(key) !== undefined;
  }

  delete(key) {
    return this.entries.delete(key);
  }

  get size() {
    let count = 0;
    for (const key of this.entries.keys()) {
      if (this.get(key) !== undefined) count += 1;
    }
    return count;
  }

  clear() {
    this.entries.clear();
  }
}

module.exports = { LRUCache };
