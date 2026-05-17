import { Redis } from "@upstash/redis";

export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

export const CACHE_TTL = {
  WEEK: 60 * 60 * 24 * 7,
  DAY: 60 * 60 * 24,
  HOUR: 60 * 60,
  FIVE_MINUTES: 60 * 5,
} as const;

const inflightRequests = new Map<string, Promise<any>>();

export async function withCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  ttl: number = CACHE_TTL.DAY
): Promise<T> {
  // 1. Try Redis cache first
  const cached = await redis.get<T>(key);
  if (cached) {
    console.log(`[Cache HIT] Key: ${key}`);
    return cached;
  }

  // 2. If another request is already fetching the same key, wait for it
  const existing = inflightRequests.get(key);
  if (existing) {
    console.log(`[Cache DEDUP] Awaiting in‑flight request for ${key}`);
    return existing;
  }

  // 3. Start new fetch and register it
  console.log(`[Cache MISS] Key: ${key}. Fetching from DB...`);
  const promise = (async () => {
    try {
      const data = await fetcher();
      if (data) {
        await redis.set(key, data, { ex: ttl });
      }
      return data;
    } catch (error) {
      throw error;
    } finally {
      inflightRequests.delete(key);
    }
  })();

  inflightRequests.set(key, promise);
  return promise;
}

export async function invalidateCache(key: string) {
  await redis.del(key);
  console.log(`[Cache Invalidate] Key: ${key}`);
}

export async function invalidateCacheByPrefix(prefix: string) {

  let cursor = 0;
  do {
    const result = await redis.scan(cursor, { match: `${prefix}*`, count: 100 });
    cursor = Number(result[0]);
    const keys = result[1];
    if (keys.length > 0) {
      await redis.del(...keys);
    }
  } while (cursor !== 0);
  console.log(`[Cache Invalidate] Prefix: ${prefix}*`);
}