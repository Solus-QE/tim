/**
 * Health check for the web service.
 *
 * Returns 200 only when both Postgres and the engine respond. Used by
 * uptime monitors (UptimeRobot, Pingdom) and load-balancer probes.
 *
 * Always returns JSON. The detail keys make it easy to alert on a single
 * dependency without false-positive paging when one is down.
 */

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';

const ENGINE_URL = process.env.ENGINE_URL ?? 'http://localhost:8000';

type Check = { ok: boolean; latencyMs: number; detail?: string };

/**
 * Coarse error label for healthz. We log the full error server-side but
 * only return a short category to the caller — uptime monitors don't need
 * raw error strings, and the unauthenticated healthz endpoint should not
 * disclose internal hostnames, IPs, or stack traces.
 */
function categorize(err: unknown): string {
  if (!(err instanceof Error)) return 'unknown';
  const msg = err.message.toLowerCase();
  if (err.name === 'AbortError' || msg.includes('timeout') || msg.includes('aborted')) {
    return 'timeout';
  }
  if (msg.includes('connect') || msg.includes('econnrefused') || msg.includes('fetch failed')) {
    return 'unreachable';
  }
  if (msg.includes('auth')) return 'auth';
  return 'error';
}

async function timed(
  label: 'db' | 'engine',
  fn: () => Promise<unknown>,
): Promise<{ ok: boolean; latencyMs: number; detail?: string }> {
  const t0 = Date.now();
  try {
    await fn();
    return { ok: true, latencyMs: Date.now() - t0 };
  } catch (err) {
    // Full error to server logs for operator debugging; coarse category to caller.
    console.error(`healthz:${label} failed`, err);
    return {
      ok: false,
      latencyMs: Date.now() - t0,
      detail: categorize(err),
    };
  }
}

export async function GET() {
  const [db, engine]: [Check, Check] = await Promise.all([
    timed('db', async () => {
      // Lightweight ping; doesn't touch any user table.
      await prisma.$queryRaw`SELECT 1`;
    }),
    timed('engine', async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3000);
      try {
        const res = await fetch(`${ENGINE_URL}/health`, {
          signal: ctrl.signal,
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`engine ${res.status}`);
      } finally {
        clearTimeout(t);
      }
    }),
  ]);

  const ok = db.ok && engine.ok;
  return NextResponse.json(
    {
      ok,
      checks: { db, engine },
      timestamp: new Date().toISOString(),
    },
    {
      status: ok ? 200 : 503,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
