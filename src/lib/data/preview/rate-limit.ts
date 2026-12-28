import "server-only";
import type { PreviewStore } from "./store";

/**
 * Fixed-window limiter for preview mode. Returns false when the limit is hit.
 * (The Supabase backend limits check-in in Postgres and the rest in Supabase Auth.)
 */
export function hitRateLimit(store: PreviewStore, key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = store.rateLimits.get(key);
  if (!entry || entry.resetAt <= now) {
    store.rateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count++;
  return entry.count <= max;
}
