type Bucket = { count: number; startedAt: number };

const buckets = new Map<string, Bucket>();
const windowMs = 60_000;

export function takeAiRequestSlot(userId: string, action: 'generate' | 'test') {
  const key = `${action}:${userId}`;
  const now = Date.now();
  const limit = action === 'generate' ? 3 : 6;
  const current = buckets.get(key);
  if (!current || now - current.startedAt >= windowMs) {
    buckets.set(key, { count: 1, startedAt: now });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (current.count >= limit) return { allowed: false, retryAfterSeconds: Math.ceil((windowMs - (now - current.startedAt)) / 1000) };
  current.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}
