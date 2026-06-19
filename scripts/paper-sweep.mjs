#!/usr/bin/env node
/**
 * One-shot paper limit-order sweep.
 *
 * POSTs to the web sweep route (/api/paper/sweep) with the CRON_SECRET. The
 * route asks the engine which resting limit orders trigger at live Massive
 * quotes (mock by default) and persists the fills under a per-desk lock.
 *
 * Run it on a cron / interval, or wire it to Inngest later:
 *
 *   pnpm paper:sweep
 *   # explicit:
 *   APP_URL=https://app.example.com CRON_SECRET=... node scripts/paper-sweep.mjs
 *   # every 30s in a shell loop (dev):
 *   while true; do pnpm paper:sweep; sleep 30; done
 *
 * Exits non-zero on failure so a cron can alert. PAPER ONLY - no real money.
 */

const APP_URL = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(
  /\/$/,
  '',
);
// Matches the dev fallback in apps/web/src/lib/cron.ts so a no-setup dev sweep
// authenticates; set CRON_SECRET in production (both sides read the same env).
const CRON_SECRET = process.env.CRON_SECRET ?? 'dev_only_replace_me';

async function main() {
  const res = await fetch(`${APP_URL}/api/paper/sweep`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${CRON_SECRET}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`[paper:sweep] failed: ${res.status} ${text}`);
    process.exit(1);
  }
  console.log(`[paper:sweep] ${text}`);
}

main().catch((err) => {
  console.error('[paper:sweep] error', err);
  process.exit(1);
});
