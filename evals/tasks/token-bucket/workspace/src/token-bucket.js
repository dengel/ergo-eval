class TokenBucket {
  constructor(capacity, refillPerSecond, options = {}) {
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.tokens = capacity;
    this.updatedAt = Date.now();
    this.queue = [];
    this.timer = null;
  }

  _refill() {
    const now = Date.now();
    const elapsed = Math.max(0, now - this.updatedAt) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSecond);
    this.updatedAt = now;
  }

  get available() {
    this._refill();
    return this.tokens;
  }

  tryRemove(amount) {
    this._refill();
    if (this.tokens >= amount) {
      this.tokens -= amount;
      return true;
    }
    return false;
  }

  async remove(amount, options = {}) {
    if (this.tryRemove(amount)) return;
    await new Promise((resolve) => {
      this.queue.push({ amount, resolve });
      this._schedule();
    });
  }

  _schedule() {
    if (this.timer || !this.queue.length) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this._refill();
      while (this.queue.length) {
        const waiter = this.queue[0];
        if (this.tokens < waiter.amount) break;
        this.queue.shift();
        this.tokens -= waiter.amount;
        waiter.resolve();
      }
      this._schedule();
    }, 10);
  }

  refund(amount) {
    this.tokens = Math.min(this.capacity, this.tokens + amount);
  }
}

module.exports = { TokenBucket };
