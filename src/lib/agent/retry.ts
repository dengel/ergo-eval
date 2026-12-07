const TRANSIENT_PATTERNS = [
  "connection error",
  "fetch failed",
  "network",
  "timeout",
  "timed out",
  "socket",
  "econnreset",
  "econnrefused",
  "etimedout",
  "enotfound",
  "rate_limit",
  "overloaded",
  "too many requests",
  "temporarily unavailable",
  "service unavailable",
  "internal server error",
  "bad gateway",
  "gateway timeout",
  " 429",
  " 500",
  " 502",
  " 503",
  " 504",
];

export function isTransientProviderError(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  const normalized = text.toLowerCase();
  return TRANSIENT_PATTERNS.some((pattern) => normalized.includes(pattern));
}

export async function withProviderRetry<T>(
  operation: () => Promise<T>,
  options?: { attempts?: number; baseDelayMs?: number },
): Promise<T> {
  const attempts = Math.max(1, options?.attempts || 3);
  const baseDelayMs = options?.baseDelayMs || 1_000;
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt >= attempts || !isTransientProviderError(error)) throw error;
      await new Promise((resolve) =>
        setTimeout(resolve, baseDelayMs * 2 ** (attempt - 1)),
      );
    }
  }
  throw lastError;
}
