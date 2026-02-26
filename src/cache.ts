/**
 * PromptCache — in-memory cache with stale tracking and optional persistent backing store.
 *
 * Supports:
 *  - TTL-based freshness with a separate stale window
 *  - Persistent CacheStore adapter (Redis, file, etc.)
 *  - Background-refresh dedup (prevents duplicate revalidation)
 */

import type { CacheStore } from "./types.js";

interface CacheEntry {
  value: string;
  /** Timestamp (ms) — entry is "fresh" before this. */
  expiry: number;
  /** Timestamp (ms) — entry is "stale-but-usable" before this, dead after. */
  staleExpiry: number;
}

export class PromptCache {
  private memory = new Map<string, CacheEntry>();
  private refreshing = new Set<string>();
  private store: CacheStore | null;

  constructor(store?: CacheStore) {
    this.store = store ?? null;
  }

  /**
   * Look up a key.  Returns `{ value, stale }` if found, `null` if fully expired or missing.
   * - stale=false → value is fresh (within TTL)
   * - stale=true  → value is past TTL but within staleTtl window
   */
  async get(key: string): Promise<{ value: string; stale: boolean } | null> {
    const entry = this.memory.get(key);
    if (entry) {
      const now = Date.now();
      if (now < entry.expiry) {
        return { value: entry.value, stale: false };
      }
      if (now < entry.staleExpiry) {
        return { value: entry.value, stale: true };
      }
      this.memory.delete(key);
    }

    // Fallback to persistent store (always treated as stale since we can't know age)
    if (this.store) {
      try {
        const stored = await this.store.get(key);
        if (stored !== null) {
          return { value: stored, stale: true };
        }
      } catch {
        // Persistent store failure is non-fatal
      }
    }

    return null;
  }

  /**
   * Store a value with both a fresh TTL and a stale TTL.
   * staleTtlSeconds must be >= ttlSeconds (enforced internally).
   */
  async set(
    key: string,
    value: string,
    ttlSeconds: number,
    staleTtlSeconds: number
  ): Promise<void> {
    const effectiveStale = Math.max(staleTtlSeconds, ttlSeconds);
    const now = Date.now();
    this.memory.set(key, {
      value,
      expiry: now + ttlSeconds * 1000,
      staleExpiry: now + effectiveStale * 1000,
    });

    if (this.store) {
      try {
        await this.store.set(key, value, effectiveStale);
      } catch {
        // Persistent store failure is non-fatal
      }
    }
  }

  /** Check if a background refresh is already in progress for this key. */
  isRefreshing(key: string): boolean {
    return this.refreshing.has(key);
  }

  markRefreshing(key: string): void {
    this.refreshing.add(key);
  }

  clearRefreshing(key: string): void {
    this.refreshing.delete(key);
  }

  clear(): void {
    this.memory.clear();
    this.refreshing.clear();
  }
}
