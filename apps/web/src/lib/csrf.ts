/**
 * Origin-based CSRF defense for state-changing API routes.
 *
 * Our session cookies use `sameSite=lax`, which already blocks cross-site
 * POSTs from including them. This is defense-in-depth: even if a future
 * change relaxes the cookie policy or a browser bug lets a cross-origin
 * POST through, we still reject it.
 *
 * The check: any non-GET / non-HEAD request must carry an `Origin` (or
 * `Referer` as fallback) whose host matches our own host.
 *
 * Trust model: this protects against forged requests *from a browser
 * session*. It does NOT replace auth — every state-changing route still
 * calls `requireSession()` / `requireAdmin()` separately.
 */

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Returns true when the request looks same-origin or is a safe method. */
export function isSameOrigin(req: Request): boolean {
  if (SAFE_METHODS.has(req.method)) return true;

  const host = req.headers.get('host');
  if (!host) return false;

  // `Origin` is set on every fetch() POST from a browser. Curl + same-host
  // tooling won't set it, but anything CSRF-exploitable will.
  const origin = req.headers.get('origin');
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      return originHost === host;
    } catch {
      return false;
    }
  }

  // Fallback to Referer when Origin is missing (older fetch flows; some
  // mobile webviews drop Origin).
  const referer = req.headers.get('referer');
  if (referer) {
    try {
      const refererHost = new URL(referer).host;
      return refererHost === host;
    } catch {
      return false;
    }
  }

  // No Origin and no Referer on a state-changing request — refuse.
  // Server-to-server callers should hit dedicated, secret-gated endpoints
  // (engine ENGINE_SHARED_SECRET), not these.
  return false;
}

import { NextResponse } from 'next/server';

/** Standard 403 response when origin check fails. */
export function originRejectedResponse(): NextResponse {
  return NextResponse.json(
    { ok: false, error: 'Cross-origin request rejected.' },
    { status: 403 },
  );
}
