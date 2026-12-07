class LRUCache {
  constructor(capacity, options = {}) {
    if (!Number.isInteger(capacity) || capacity < 0) {
      throw new RangeError("capacity must be a non-negative integer");
    }
    this.capacity = capacity;
    this.now = options.now || Date.now;
    this.defaultTTL = options.defaultTTL;
    this.entries = new Map();
  }

  _live(key) {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt !== null && entry.expiresAt <= this.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry;
  }

  _purgeExpired() {
    for (const [key, entry] of this.entries) {
      if (entry.expiresAt !== null && entry.expiresAt <= this.now()) {
        this.entries.delete(key);
      }
    }
  }

  get(key) {
    const entry = this._live(key);
    if (!entry) return undefined;
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key, value, ttlMs) {
    if (this.capacity === 0) {
      this.entries.delete(key);
      return;
    }
    const ttl = ttlMs === undefined ? this.defaultTTL : ttlMs;
    const expiresAt = ttl === undefined ? null : this.now() + ttl;
    this.entries.delete(key);
    if (expiresAt !== null && expiresAt <= this.now()) {
      this._purgeExpired();
      return;
    }
    this.entries.set(key, { value, expiresAt });
    this._purgeExpired();
    while (this.entries.size > this.capacity) {
      this.entries.delete(this.entries.keys().next().value);
    }
  }

  has(key) {
    return this._live(key) !== undefined;
  }

  delete(key) {
    return this._live(key) !== undefined && this.entries.delete(key);
  }

  get size() {
    this._purgeExpired();
    return this.entries.size;
  }

  clear() {
    this.entries.clear();
  }
}

module.exports = { LRUCache };
