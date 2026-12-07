function abortReason(signal) {
  if (signal && signal.reason !== undefined) return signal.reason;
  if (typeof DOMException === "function") {
    return new DOMException("This operation was aborted", "AbortError");
  }
  const error = new Error("This operation was aborted");
  error.name = "AbortError";
  return error;
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw abortReason(signal);
}

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    throwIfAborted(signal);
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      reject(abortReason(signal));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function retry(operation, options = {}) {
  const retries = options.retries ?? 2;
  const delayMs = options.delayMs ?? 25;
  const onRetry = options.onRetry;
  const signal = options.signal;

  throwIfAborted(signal);

  for (let attempt = 0; ; attempt += 1) {
    throwIfAborted(signal);
    try {
      return await operation(attempt);
    } catch (error) {
      if (attempt >= retries) throw error;
      if (onRetry) onRetry(error, attempt + 1, delayMs);
      throwIfAborted(signal);
      if (delayMs > 0) await sleep(delayMs, signal);
    }
  }
}

module.exports = { retry };
