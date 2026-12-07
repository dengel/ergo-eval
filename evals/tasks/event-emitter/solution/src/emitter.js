class EventEmitter {
  constructor() {
    this.events = new Map();
    this._waiters = new Set();
  }

  on(type, listener) {
    if (typeof listener !== "function") throw new TypeError("listener must be a function");
    if (!this.events.has(type)) this.events.set(type, []);
    this.events.get(type).push(listener);
    return this;
  }

  once(type, listener) {
    const wrapper = (...args) => {
      this.off(type, wrapper);
      return listener.apply(this, args);
    };
    wrapper.listener = listener;
    return this.on(type, wrapper);
  }

  off(type, listener) {
    const list = this.events.get(type);
    if (!list) return this;
    for (let index = list.length - 1; index >= 0; index--) {
      if (list[index] === listener || list[index].listener === listener) {
        list.splice(index, 1);
        break;
      }
    }
    if (!list.length) this.events.delete(type);
    return this;
  }

  removeAllListeners(type) {
    if (type === undefined) this.events.clear();
    else this.events.delete(type);
    return this;
  }

  rawListeners(type) {
    return (this.events.get(type) || []).slice();
  }

  listeners(type) {
    return this.rawListeners(type).map((listener) => listener.listener || listener);
  }

  listenerCount(type) {
    return (this.events.get(type) || []).length;
  }

  _snapshot(type, args) {
    const list = this.rawListeners(type);
    if (type === "error" && !list.length) {
      throw args[0] instanceof Error
        ? args[0]
        : new Error(args[0] === undefined ? "Unhandled error" : String(args[0]));
    }
    return list;
  }

  _notifyWaiters(type, args) {
    for (const waiter of [...this._waiters]) {
      if (waiter.type === type) waiter.notify(args);
    }
  }

  emit(type, ...args) {
    const list = this._snapshot(type, args);
    for (const listener of list) listener.apply(this, args);
    this._notifyWaiters(type, args);
    return list.length > 0;
  }

  async emitAsync(type, ...args) {
    const list = this._snapshot(type, args);
    for (const listener of list) await listener.apply(this, args);
    this._notifyWaiters(type, args);
    return list.length > 0;
  }

  waitFor(type, options = {}) {
    return new Promise((resolve, reject) => {
      let settled = false;
      let timer = null;
      const cleanup = () => {
        if (timer) clearTimeout(timer);
        if (options.signal) options.signal.removeEventListener("abort", onAbort);
        this._waiters.delete(waiter);
      };
      const finish = (fn, value) => {
        if (settled) return;
        settled = true;
        cleanup();
        fn(value);
      };
      const onAbort = () => {
        const reason = options.signal.reason !== undefined
          ? options.signal.reason
          : Object.assign(new Error("This operation was aborted"), { name: "AbortError" });
        finish(reject, reason);
      };
      const waiter = {
        type,
        notify: (args) => finish(resolve, args.length <= 1 ? args[0] : args),
      };
      if (options.signal?.aborted) {
        onAbort();
        return;
      }
      if (options.signal) options.signal.addEventListener("abort", onAbort, { once: true });
      if (options.timeout !== undefined) {
        timer = setTimeout(() => {
          finish(
            reject,
            Object.assign(new Error("Timed out waiting for event"), { name: "TimeoutError" }),
          );
        }, options.timeout);
      }
      this._waiters.add(waiter);
    });
  }

  eventNames() {
    return [...this.events.keys()];
  }
}
EventEmitter.prototype.addListener = EventEmitter.prototype.on;
EventEmitter.prototype.removeListener = EventEmitter.prototype.off;

module.exports = { EventEmitter };
