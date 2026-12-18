import "server-only";

export const DEFAULT_MAX_STALE_MS = 30 * 60_000;
const MAX_CACHE_ENTRIES = 500;

export type CacheStatus = "HIT" | "MISS" | "STALE";

export type CacheResult<T> = {
  data: T;
  isStale: boolean;
  cacheStatus: CacheStatus;
  updatedAt: number;
};

export type CacheFetchOptions = {
  ttlMs: number;
  maxStaleMs?: number;
};

type CacheEntry<T> = {
  data: T;
  expiresAt: number;
  updatedAt: number;
};

type CacheStore = {
  entries: Map<string, CacheEntry<unknown>>;
  inFlight: Map<string, Promise<CacheResult<unknown>>>;
};

const GLOBAL_CACHE_SYMBOL = Symbol.for("hanpla-chart.server-ttl-cache");

type GlobalWithCache = typeof globalThis & {
  [GLOBAL_CACHE_SYMBOL]?: CacheStore;
};

const getGlobalCacheStore = (): CacheStore => {
  const globalObj = globalThis as GlobalWithCache;
  if (!globalObj[GLOBAL_CACHE_SYMBOL]) {
    globalObj[GLOBAL_CACHE_SYMBOL] = {
      entries: new Map<string, CacheEntry<unknown>>(),
      inFlight: new Map<string, Promise<CacheResult<unknown>>>(),
    };
  }
  return globalObj[GLOBAL_CACHE_SYMBOL];
};

/**
 * Server-side TTL cache with singleflight request coalescing and
 * stale-while-revalidate error fallback.
 */
export class ServerTtlCache {
  private readonly store: CacheStore;

  constructor(store?: CacheStore) {
    this.store = store ?? getGlobalCacheStore();
  }

  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: CacheFetchOptions,
  ): Promise<CacheResult<T>> {
    const now = Date.now();
    const existingEntry = this.store.entries.get(key) as
      | CacheEntry<T>
      | undefined;

    if (existingEntry && now < existingEntry.expiresAt) {
      return {
        data: existingEntry.data,
        isStale: false,
        cacheStatus: "HIT",
        updatedAt: existingEntry.updatedAt,
      };
    }

    const activeFlight = this.store.inFlight.get(key) as
      | Promise<CacheResult<T>>
      | undefined;
    if (activeFlight) {
      return activeFlight;
    }

    const maxStaleMs = options.maxStaleMs ?? DEFAULT_MAX_STALE_MS;

    const flightPromise: Promise<CacheResult<T>> = (async () => {
      await Promise.resolve();
      try {
        const freshData = await fetcher();
        const updatedAt = Date.now();
        this.setEntry(key, freshData, updatedAt + options.ttlMs, updatedAt);

        return {
          data: freshData,
          isStale: false,
          cacheStatus: "MISS",
          updatedAt,
        };
      } catch (error: unknown) {
        if (
          existingEntry &&
          Date.now() - existingEntry.updatedAt <= maxStaleMs
        ) {
          console.warn(
            `[server-cache] Fetch failed for "${key}"; returning stale cache.`,
            error,
          );
          return {
            data: existingEntry.data,
            isStale: true,
            cacheStatus: "STALE",
            updatedAt: existingEntry.updatedAt,
          };
        }
        throw error;
      } finally {
        this.store.inFlight.delete(key);
      }
    })();

    this.store.inFlight.set(key, flightPromise);
    return flightPromise;
  }

  invalidate(key: string): void {
    this.store.entries.delete(key);
  }

  clear(): void {
    this.store.entries.clear();
  }

  size(): number {
    return this.store.entries.size;
  }

  private setEntry<T>(
    key: string,
    data: T,
    expiresAt: number,
    updatedAt: number,
  ): void {
    if (
      !this.store.entries.has(key) &&
      this.store.entries.size >= MAX_CACHE_ENTRIES
    ) {
      const oldestKey = this.store.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.entries.delete(oldestKey);
      }
    }

    this.store.entries.set(key, {
      data,
      expiresAt,
      updatedAt,
    });
  }
}

export const serverCache = new ServerTtlCache();

export const getOrFetchWithCache = <T>(
  key: string,
  fetcher: () => Promise<T>,
  options: CacheFetchOptions,
): Promise<CacheResult<T>> => {
  return serverCache.getOrFetch(key, fetcher, options);
};
