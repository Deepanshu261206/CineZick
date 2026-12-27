interface CacheEntry<T> {
  value: T;
  fetchedAt: string;
  expiresAt: number;
}

export class MemoryTtlCache<T> {
  private readonly store: Map<string, CacheEntry<T>>;
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlMs: number, maxEntries = 200) {
    this.store = new Map();
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }

  getFresh(key: string): { value: T; fetchedAt: string } | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) return null;
    return { value: entry.value, fetchedAt: entry.fetchedAt };
  }

  getStale(key: string): { value: T; fetchedAt: string } | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    return { value: entry.value, fetchedAt: entry.fetchedAt };
  }

  set(key: string, value: T): string {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (typeof oldestKey === 'string') {
        this.store.delete(oldestKey);
      }
    }
    const fetchedAt = new Date().toISOString();
    this.store.set(key, {
      value,
      fetchedAt,
      expiresAt: Date.now() + this.ttlMs,
    });
    return fetchedAt;
  }
}
