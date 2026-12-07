function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retry(operation, options = {}) {
  const retries = options.retries ?? 2;
  const delayMs = options.delayMs ?? 25;
  const onRetry = options.onRetry;

  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation(attempt);
    } catch (error) {
      if (attempt >= retries) throw error;
      if (onRetry) onRetry(error, attempt + 1, delayMs);
      if (delayMs > 0) await sleep(delayMs);
    }
  }
}

module.exports = { retry };
