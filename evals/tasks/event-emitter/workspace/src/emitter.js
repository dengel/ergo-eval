class EventEmitter {
  constructor() {
    this.events = new Map();
  }

  on(type, listener) {
    if (!this.events.has(type)) this.events.set(type, []);
    this.events.get(type).push(listener);
    return this;
  }

  once(type, listener) {
    const wrapper = (...args) => {
      this.off(type, wrapper);
      listener.apply(this, args);
    };
    wrapper.listener = listener;
    return this.on(type, wrapper);
  }

  off(type, listener) {
    const list = this.events.get(type) || [];
    const index = list.indexOf(listener);
    if (index >= 0) list.splice(index, 1);
    return this;
  }

  removeAllListeners(type) {
    if (type === undefined) this.events.clear();
    else this.events.delete(type);
    return this;
  }

  listeners(type) {
    return (this.events.get(type) || []).slice();
  }

  rawListeners(type) {
    return this.listeners(type);
  }

  listenerCount(type) {
    return (this.events.get(type) || []).length;
  }

  emit(type, ...args) {
    const list = (this.events.get(type) || []).slice();
    for (const listener of list) listener.apply(this, args);
    return list.length > 0;
  }

  async emitAsync(type, ...args) {
    return this.emit(type, ...args);
  }

  waitFor(type) {
    return new Promise((resolve) => {
      this.once(type, (...args) => resolve(args.length <= 1 ? args[0] : args));
    });
  }

  eventNames() {
    return [...this.events.keys()];
  }
}
EventEmitter.prototype.addListener = EventEmitter.prototype.on;
EventEmitter.prototype.removeListener = EventEmitter.prototype.off;

module.exports = { EventEmitter };
