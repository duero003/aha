import { errors } from "./errors";

// Basic in-memory sliding window. Per serverless instance only: fine for ~20 users.
const buckets = new Map<string, number[]>();

export function rateLimit(
  bucket: string,
  id: string,
  opts: { max: number; windowMs: number },
  now: number = Date.now(),
): void {
  const key = `${bucket}:${id}`;
  const recent = (buckets.get(key) ?? []).filter((t) => now - t < opts.windowMs);
  if (recent.length >= opts.max) {
    buckets.set(key, recent);
    throw errors.rateLimited();
  }
  recent.push(now);
  buckets.set(key, recent);
}

export function resetRateLimits(): void {
  buckets.clear();
}
