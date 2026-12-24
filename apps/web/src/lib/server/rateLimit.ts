import type { NextRequest } from 'next/server';
import { incrementPgRateLimit, isPostgresConfigured } from './pgStore';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function isDistributedRateLimitEnabled(): boolean {
  return Boolean(
    (process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()) ||
      isPostgresConfigured()
  );
}

export function getRateLimitDriverLabel(): 'upstash-redis' | 'postgresql-distributed' | 'memory' {
  if (process.env.UPSTASH_REDIS_REST_URL?.trim() && process.env.UPSTASH_REDIS_REST_TOKEN?.trim()) {
    return 'upstash-redis';
  }
  if (isPostgresConfigured()) {
    return 'postgresql-distributed';
  }
  return 'memory';
}

export function getClientIp(req: NextRequest): string {
  const vercelFwd = req.headers.get('x-vercel-forwarded-for');
  if (vercelFwd) return vercelFwd.split(',')[0].trim();
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return '127.0.0.1';
}

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): { allowed: boolean; retryAfterSec: number; remaining: number } {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets.entries()) {
      if (b.resetAt <= now) buckets.delete(k);
    }
  }

  const existing = buckets.get(params.key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(params.key, { count: 1, resetAt: now + params.windowMs });
    return {
      allowed: true,
      retryAfterSec: Math.ceil(params.windowMs / 1000),
      remaining: params.limit - 1,
    };
  }

  if (existing.count >= params.limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      remaining: 0,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    remaining: Math.max(0, params.limit - existing.count),
  };
}

/**
 * Distributed edge rate limiter:
 * 1. Upstash Redis REST pipeline when configured
 * 2. Atomic Neon PostgreSQL `civicpulse_rate_limits` SQL counter across all serverless lambdas
 * 3. In-memory sliding bucket fallback when running offline without Postgres/Redis
 */
export async function checkRateLimitDistributed(params: {
  key: string;
  limit: number;
  windowMs: number;
}): Promise<{
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
  backend: 'redis' | 'postgresql' | 'memory';
}> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    try {
      const redisKey = `rl:${params.key}`;
      const res = await fetch(`${url.replace(/\/+$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(1500),
        body: JSON.stringify([
          ['INCR', redisKey],
          ['PTTL', redisKey],
        ]),
      });

      if (res.ok) {
        const results = (await res.json()) as Array<{ result?: number }>;
        const count = Number(results?.[0]?.result ?? 1);
        let pttl = Number(results?.[1]?.result ?? -1);

        if (count === 1 || pttl < 0) {
          await fetch(
            `${url.replace(/\/+$/, '')}/pexpire/${encodeURIComponent(redisKey)}/${params.windowMs}`,
            {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}` },
              signal: AbortSignal.timeout(1000),
            }
          ).catch(() => undefined);
          pttl = params.windowMs;
        }

        const retryAfterSec = Math.max(1, Math.ceil(pttl / 1000));
        if (count > params.limit) {
          return { allowed: false, retryAfterSec, remaining: 0, backend: 'redis' };
        }
        return {
          allowed: true,
          retryAfterSec,
          remaining: Math.max(0, params.limit - count),
          backend: 'redis',
        };
      }
    } catch {
      // fall through to Postgres/memory
    }
  }

  if (isPostgresConfigured()) {
    const pgRes = await incrementPgRateLimit(params);
    if (pgRes) {
      return { ...pgRes, backend: 'postgresql' };
    }
  }

  return { ...checkRateLimit(params), backend: 'memory' };
}
