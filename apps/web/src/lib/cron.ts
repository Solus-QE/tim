// Server-to-server auth for the limit-order sweep route.
//
// The sweep (apps/web/src/app/api/paper/sweep) is triggered by a cron/worker
// (scripts/paper-sweep.mjs, or Inngest later), not a browser, so it carries a
// shared CRON_SECRET in an Authorization header instead of a session cookie +
// same-origin check. The secret is compared in constant time.

import { timingSafeEqual } from 'node:crypto';

// Fail fast on a missing secret in production (mirrors lib/engine.ts's
// resolveEngineSecret). In dev we fall back to a public default so the worker
// runs with zero setup; the sweep mutates only PAPER data, never real money.
function resolveCronSecret(): string {
  const s = process.env.CRON_SECRET;
  if (s && s.length > 0) return s;
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'CRON_SECRET must be set in production. Generate with: ' +
        'node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))".',
    );
  }
  return 'dev_only_replace_me';
}

const CRON_SECRET = resolveCronSecret();

/**
 * True when the request carries the cron shared secret as
 * `Authorization: Bearer <CRON_SECRET>`, compared in constant time. The length
 * pre-check is safe: the expected length is not secret-derived.
 */
export function isCronAuthorized(req: Request): boolean {
  const provided = Buffer.from(req.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${CRON_SECRET}`);
  if (provided.length !== expected.length) return false;
  return timingSafeEqual(provided, expected);
}
