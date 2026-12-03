"use client";

interface CacheEntry {
  data: unknown;
  ts: number;
}

const cacheStore = new Map<string, CacheEntry>();
const inflightRequests = new Map<string, Promise<unknown>>();

const DEFAULT_TTL_MS = 25_000;

export function getCached<T>(url: string): T | null {
  const entry = cacheStore.get(url);
  return entry ? (entry.data as T) : null;
}

export async function fetchWithCache<T>(
  url: string,
  options?: { force?: boolean; ttlMs?: number }
): Promise<T | null> {
  const force = options?.force ?? false;
  const ttlMs = options?.ttlMs ?? DEFAULT_TTL_MS;

  if (!force) {
    const existing = cacheStore.get(url);
    if (existing && Date.now() - existing.ts < ttlMs) {
      return existing.data as T;
    }
  }

  const inflight = inflightRequests.get(url);
  if (inflight) {
    return (await inflight) as T | null;
  }

  const req = fetch(url)
    .then(async (res) => {
      if (!res.ok) return null;
      const json = await res.json();
      cacheStore.set(url, { data: json, ts: Date.now() });
      return json;
    })
    .catch(() => null)
    .finally(() => {
      inflightRequests.delete(url);
    });

  inflightRequests.set(url, req);
  return (await req) as T | null;
}

export function prefetchUrl(url: string, ttlMs = DEFAULT_TTL_MS): void {
  const existing = cacheStore.get(url);
  if (existing && Date.now() - existing.ts < ttlMs) {
    return;
  }
  if (inflightRequests.has(url)) {
    return;
  }
  void fetchWithCache(url, { ttlMs });
}

export function invalidateCache(prefix?: string): void {
  if (!prefix) {
    cacheStore.clear();
    return;
  }
  for (const key of cacheStore.keys()) {
    if (key.startsWith(prefix)) {
      cacheStore.delete(key);
    }
  }
}

export function clearAllCache(): void {
  cacheStore.clear();
  inflightRequests.clear();
}
