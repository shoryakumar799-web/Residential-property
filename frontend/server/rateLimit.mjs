export function createRateLimiter({ windowMs = 10 * 60 * 1000, maxRequests = 15 } = {}) {
  const hits = new Map();

  return function checkRateLimit(key) {
    const now = Date.now();
    const cutoff = now - windowMs;
    const timestamps = (hits.get(key) || []).filter((ts) => ts > cutoff);

    if (timestamps.length >= maxRequests) {
      const oldest = timestamps[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      hits.set(key, timestamps);
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }

    timestamps.push(now);
    hits.set(key, timestamps);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, maxRequests - timestamps.length),
    };
  };
}
