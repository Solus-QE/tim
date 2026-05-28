/**
 * One canonical source of truth for the HMAC signing key used by sessions
 * and magic-link tokens.
 *
 * Centralizing this prevents the two callers from drifting (e.g. one tightens
 * the minimum length while the other doesn't), and it gives us a single
 * place to enforce the production guarantee: never ship the dev fallback.
 *
 * Trade-off: we cache the resolved Buffer in module scope so the cost is
 * paid once per process. The cache is keyed off the env value so a test
 * that mutates `AUTH_SECRET` between cases still observes the change.
 */
import { Buffer } from 'node:buffer';

// 32 chars of hex = 128 bits of entropy. Floor for a session-signing key.
export const MIN_AUTH_SECRET_LEN = 32;

const DEV_FALLBACK = 'dev_only_unsafe_secret_change_me_in_production_xxxxxxxx';

let cachedFor: string | null = null;
let cached: Buffer | null = null;

export function authSecret(): Buffer {
  const s = process.env.AUTH_SECRET ?? '';
  if (cached && cachedFor === s) return cached;

  let resolved: string;
  if (!s || s.length < MIN_AUTH_SECRET_LEN) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        `AUTH_SECRET must be set in production (>= ${MIN_AUTH_SECRET_LEN} chars, ` +
          `generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))").`,
      );
    }
    resolved = DEV_FALLBACK;
  } else {
    resolved = s;
  }
  cached = Buffer.from(resolved, 'utf8');
  cachedFor = s;
  return cached;
}
