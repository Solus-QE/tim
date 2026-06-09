/**
 * Lightweight in-process rate limiter.
 *
 * Pre-launch we don't have Redis/Upstash wired up yet (planned for Phase 1+
 * in `docs/roadmap.md`). For a single-instance Next.js deploy on Vercel
 * this in-memory limiter is the right size: zero infra, no extra latency,
 * and it bounds abuse from a single client even though it doesn't
 * coordinate across regions.
 *
 * When we scale horizontally, swap the storage backend behind `rateLimit()`
 * for an Upstash client, the call site doesn't change.
 *
 * Behavior: fixed-window counter per `(bucket, identifier)` pair. Each
 * window is `windowMs`; up to `limit` requests are allowed per window.
 * Anything beyond returns `{ ok: false, retryAfter }`.
 */

type Counter = {
  count: number;
  resetAt: number;
};

const STORE = new Map<string, Counter>();

// Periodically prune expired entries so the Map doesn't grow unbounded.
// We use a lazy sweep: every N accesses we walk up to 64 entries in Map
// insertion order (oldest first, the ones most likely to have expired)
// and drop any past their reset time. Cheap and bounded; no setInterval
// that holds the process open.
let opsSinceLastSweep = 0;
const SWEEP_EVERY = 1024;

function sweep(now: number): void {
  let checked = 0;
  for (const [key, value] of STORE) {
    if (value.resetAt <= now) STORE.delete(key);
    if (++checked >= 64) break;
  }
}

export type RateLimitResult = {
  ok: boolean;
  /** Seconds the caller must wait before retrying. 0 when ok. */
  retryAfter: number;
  /** Remaining allowed in the current window. */
  remaining: number;
  /** When the current window resets, in epoch milliseconds. */
  resetAt: number;
};

export type RateLimitOpts = {
  /** Unique label per route, e.g. "auth:sign-in" or "subscribe". */
  bucket: string;
  /** Per-client identifier, typically a hashed IP, or `ip:userId` for authed. */
  identifier: string;
  /** Max allowed requests per window. */
  limit: number;
  /** Window size in milliseconds. */
  windowMs: number;
};

export function rateLimit(opts: RateLimitOpts): RateLimitResult {
  const now = Date.now();
  if (++opsSinceLastSweep >= SWEEP_EVERY) {
    opsSinceLastSweep = 0;
    sweep(now);
  }

  const key = `${opts.bucket}::${opts.identifier}`;
  const existing = STORE.get(key);

  if (!existing || existing.resetAt <= now) {
    STORE.set(key, { count: 1, resetAt: now + opts.windowMs });
    return {
      ok: true,
      retryAfter: 0,
      remaining: Math.max(0, opts.limit - 1),
      resetAt: now + opts.windowMs,
    };
  }

  if (existing.count >= opts.limit) {
    return {
      ok: false,
      retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
      remaining: 0,
      resetAt: existing.resetAt,
    };
  }

  existing.count += 1;
  return {
    ok: true,
    retryAfter: 0,
    remaining: Math.max(0, opts.limit - existing.count),
    resetAt: existing.resetAt,
  };
}

/**
 * Extract a best-effort client identifier from a request. The app always runs
 * behind a trusted reverse proxy / load balancer in production (Vercel, Render,
 * Cloudflare), which appends the real client IP to `X-Forwarded-For`.
 *
 * SECURITY: the left-most `X-Forwarded-For` entry is fully attacker-controlled —
 * a client can send any value it likes, and the trusted proxy appends the real
 * peer to the RIGHT. Keying the limiter on the left-most entry therefore lets an
 * attacker rotate a forged header per request and get a fresh bucket every time,
 * defeating brute-force / enumeration / spam limits. We instead take the hop the
 * trusted proxy added, counted from the right by `TRUST_PROXY_HOPS` (default 1 —
 * a single proxy in front of us). With one proxy the chosen entry is the real
 * client IP and cannot be spoofed; extra forged left-most entries are ignored.
 *
 * Hashed (truncated SHA-256) so we don't store raw IPs in the rate-limit
 * map, that's defensible-by-default for any future audit of in-memory state.
 */
import { createHash } from 'node:crypto';

const TRUST_PROXY_HOPS = (() => {
  const raw = process.env.TRUST_PROXY_HOPS;
  const n = raw ? Number.parseInt(raw, 10) : 1;
  return Number.isInteger(n) && n >= 1 ? n : 1;
})();

function clientIpFromRequest(req: Request): string {
  const xff = req.headers.get('x-forwarded-for') ?? '';
  if (xff) {
    const hops = xff
      .split(',')
      .map((h) => h.trim())
      .filter(Boolean);
    if (hops.length > 0) {
      // The entry just outside our trusted proxy/proxies. Clamp so a request
      // arriving with fewer hops than expected (e.g. direct) still resolves to
      // the left-most available entry rather than out-of-bounds.
      const idx = Math.max(0, hops.length - TRUST_PROXY_HOPS);
      const candidate = hops[idx];
      if (candidate) return candidate.toLowerCase();
    }
  }
  const real = req.headers.get('x-real-ip')?.trim();
  if (real) return real.toLowerCase();
  return 'unknown';
}

export function clientIdFromRequest(req: Request, extraSalt = ''): string {
  const ip = clientIpFromRequest(req);
  // SHA-256 truncated to 16 chars is plenty of entropy for a per-IP key,
  // and avoids retaining raw IPs anywhere in memory.
  return createHash('sha256')
    .update(`${ip}::${extraSalt}`)
    .digest('hex')
    .slice(0, 16);
}

/** Standard 429 response shape used by every route. */
import { NextResponse } from 'next/server';

export function rateLimitResponse(result: RateLimitResult): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: 'Too many requests. Please slow down.',
      retryAfter: result.retryAfter,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(result.retryAfter),
        'X-RateLimit-Remaining': '0',
        'X-RateLimit-Reset': String(Math.ceil(result.resetAt / 1000)),
      },
    },
  );
}
