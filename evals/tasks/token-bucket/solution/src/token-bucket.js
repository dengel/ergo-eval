class TokenBucket {
  constructor(capacity, refillPerSecond, options = {}) {
    if (!Number.isFinite(capacity) || capacity < 0) throw new RangeError("invalid capacity");
    if (!Number.isFinite(refillPerSecond) || refillPerSecond < 0) throw new RangeError("invalid refill rate");
    this.capacity = capacity;
    this.refillPerSecond = refillPerSecond;
    this.tokens = capacity;
    this.now = options.now || Date.now;
    this.setTimeout = options.setTimeout || setTimeout;
    this.clearTimeout = options.clearTimeout || clearTimeout;
    this.updatedAt = this.now();
    this.queue = [];
    this.timer = null;
    this.timerDue = null;
  }

  _validate(amount) {
    if (!Number.isFinite(amount) || amount <= 0) throw new RangeError("amount must be > 0");
  }

  _refill() {
    const now = this.now();
    const elapsed = Math.max(0, now - this.updatedAt) / 1000;
    if (elapsed > 0) {
      this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSecond);
      this.updatedAt = now;
    }
  }

  get available() {
    this._refill();
    return this.tokens;
  }

  tryRemove(amount) {
    this._validate(amount);
    this._refill();
    if (this.tokens + Number.EPSILON < amount) return false;
    this.tokens = Math.max(0, this.tokens - amount);
    return true;
  }

  _abortError(signal) {
    if (signal.reason !== undefined) return signal.reason;
    const error = new Error("This operation was aborted");
    error.name = "AbortError";
    return error;
  }

  remove(amount, options = {}) {
    this._validate(amount);
    if (options.signal?.aborted) return Promise.reject(this._abortError(options.signal));
    if (this.tryRemove(amount)) return Promise.resolve();
    if (amount > this.capacity) {
      return Promise.reject(new RangeError("amount exceeds bucket capacity"));
    }
    return new Promise((resolve, reject) => {
      const waiter = { amount, resolve, reject, signal: options.signal, onAbort: null };
      if (waiter.signal) {
        waiter.onAbort = () => {
          const index = this.queue.indexOf(waiter);
          if (index >= 0) this.queue.splice(index, 1);
          this._schedule();
          reject(this._abortError(waiter.signal));
        };
        waiter.signal.addEventListener("abort", waiter.onAbort, { once: true });
      }
      this.queue.push(waiter);
      this._schedule();
    });
  }

  _waiterDone(waiter) {
    if (waiter.signal && waiter.onAbort) {
      waiter.signal.removeEventListener("abort", waiter.onAbort);
    }
  }

  _schedule() {
    if (this.timer) {
      this.clearTimeout(this.timer);
      this.timer = null;
      this.timerDue = null;
    }
    if (!this.queue.length || this.refillPerSecond <= 0) return;
    this._refill();
    while (this.queue.length && this.tokens >= this.queue[0].amount) {
      const waiter = this.queue.shift();
      this.tokens -= waiter.amount;
      this._waiterDone(waiter);
      waiter.resolve();
    }
    if (!this.queue.length || this.refillPerSecond <= 0) return;
    const missing = Math.max(0, this.queue[0].amount - this.tokens);
    const delay = Math.max(1, Math.ceil((missing / this.refillPerSecond) * 1000));
    this.timerDue = this.now() + delay;
    this.timer = this.setTimeout(() => {
      this.timer = null;
      this.timerDue = null;
      this._refill();
      this._schedule();
    }, delay);
  }

  refund(amount) {
    this._validate(amount);
    this._refill();
    this.tokens = Math.min(this.capacity, this.tokens + amount);
    this._schedule();
  }
}

module.exports = { TokenBucket };
