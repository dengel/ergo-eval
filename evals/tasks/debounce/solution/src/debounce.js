function debounce(fn, wait, options = {}) {
  const leading = options.leading === true;
  const trailing = options.trailing !== false;
  const maxWait = options.maxWait === undefined ? null : Math.max(0, Number(options.maxWait));
  if (maxWait !== null && !Number.isFinite(maxWait)) throw new TypeError("invalid maxWait");

  let timer = null;
  let maxTimer = null;
  let lastArgs;
  let lastThis;
  let result;
  let inBurst = false;
  let trailingPending = false;

  function clearTimer() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function clearMaxTimer() {
    if (maxTimer) clearTimeout(maxTimer);
    maxTimer = null;
  }

  function reset() {
    clearTimer();
    clearMaxTimer();
    inBurst = false;
    trailingPending = false;
    lastArgs = undefined;
    lastThis = undefined;
  }

  function invoke() {
    const args = lastArgs;
    const receiver = lastThis;
    result = fn.apply(receiver, args);
    return result;
  }

  function startMaxTimer() {
    if (maxWait === null || maxTimer) return;
    maxTimer = setTimeout(() => {
      maxTimer = null;
      if (trailingPending) invoke();
      else if (inBurst) {
        // A leading-only burst has ended by the time maxWait elapses.
        inBurst = false;
        clearTimer();
      }
    }, maxWait);
  }

  function onTrailingTimer() {
    timer = null;
    if (trailingPending) {
      invoke();
      if (leading) {
        // The trailing call starts a new idle period; the next call is a new burst.
        inBurst = false;
      } else {
        inBurst = false;
      }
    } else {
      inBurst = false;
    }
    clearMaxTimer();
    lastArgs = undefined;
    lastThis = undefined;
  }

  function schedule() {
    clearTimer();
    timer = setTimeout(onTrailingTimer, wait);
  }

  function debounced(...args) {
    lastArgs = args;
    lastThis = this;

    if (!inBurst) {
      inBurst = true;
      if (leading) {
        invoke();
        if (!trailing) {
          trailingPending = false;
          lastArgs = undefined;
          lastThis = undefined;
          clearTimer();
          clearMaxTimer();
          schedule();
          return result;
        }
      } else {
        startMaxTimer();
      }
    } else if (!leading) {
      startMaxTimer();
    }

    trailingPending = trailing;
    if (trailing) schedule();
    else {
      clearTimer();
      clearMaxTimer();
      // Keep suppressing leading calls until the burst's wait expires.
      timer = setTimeout(() => {
        timer = null;
        inBurst = false;
        trailingPending = false;
        lastArgs = undefined;
        lastThis = undefined;
      }, wait);
    }
    return result;
  }

  debounced.cancel = () => reset();

  debounced.flush = () => {
    if (trailingPending && inBurst) {
      const value = invoke();
      reset();
      return value;
    }
    return result;
  };

  debounced.pending = () => trailingPending;
  return debounced;
}

module.exports = { debounce };
