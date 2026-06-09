/**
 * GET /api/auth/magic-link/redeem?token=...
 *
 * Validate + single-use-consume a magic-link token. On success, sets the
 * session cookie and redirects to /dashboard. On any failure (bad sig,
 * expired, replayed), redirects to /sign-in?error=link_invalid with a
 * generic error code so we never disclose which validity check failed.
 *
 * GET is appropriate here because the link is delivered by email and
 * users click it; the persisted consumed-token store + tight TTL prevents
 * the usual GET-side-effects concerns (replay, browser prefetch).
 */

import { NextResponse } from 'next/server';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { consumeMagicLinkToken, verifyMagicLinkToken } from '@/lib/magic-link';
import { setSessionCookie, upsertUserWithClient } from '@/lib/auth';
import { prisma } from '@/lib/db';

const RL = { limit: 30, windowMs: 60_000 } as const;

export async function GET(req: Request) {
  // No CSRF check, GET with `Authorization` from URL is by design.
  // Rate limit guards against bulk token-guessing on the off chance an
  // attacker has a token oracle (they don't; HMAC).
  const rl = rateLimit({
    bucket: 'auth:magic-link:redeem',
    identifier: clientIdFromRequest(req),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  const url = new URL(req.url);
  const token = url.searchParams.get('token') ?? '';
  // Cap before doing crypto work, a 100KB token is an attacker waste-our-CPU vector.
  if (token.length === 0 || token.length > 600) {
    return redirectNoStore(new URL('/sign-in?error=link_invalid', url));
  }

  const verified = verifyMagicLinkToken(token);
  if (!verified) {
    return redirectNoStore(new URL('/sign-in?error=link_invalid', url));
  }

  // A magic link must NOT bypass the authenticator-app second factor. If this
  // email already belongs to an account with TOTP enabled, refuse to complete
  // sign-in here and send the user to the password + code path (which does
  // enforce the second factor). We check this BEFORE consuming the single-use
  // token so a refused link is not silently burned — it simply expires unused,
  // and the user can still sign in normally. New accounts (no TOTP yet) and
  // 2FA-disabled accounts are unaffected and continue through below.
  const existing = await prisma.user.findUnique({
    where: { email: verified.email },
    select: { totpCredential: { select: { enabledAt: true } } },
  });
  if (existing?.totpCredential?.enabledAt) {
    return redirectNoStore(new URL('/sign-in?error=mfa_use_password', url));
  }

  try {
    const user = await prisma.$transaction(async (tx) => {
      await consumeMagicLinkToken(tx, verified);
      return upsertUserWithClient(tx, verified.email, verified.role, {
        emailVerifiedAt: new Date(),
      });
    });
    await setSessionCookie(user.id, {
      userAgent: req.headers.get('user-agent'),
      ipHash: clientIdFromRequest(req),
    });
  } catch (err) {
    if (isConsumedTokenConflict(err)) {
      return redirectNoStore(new URL('/sign-in?error=link_invalid', url));
    }
    console.error('magic link upsert failed', err);
    return redirectNoStore(new URL('/sign-in?error=server', url));
  }

  return redirectNoStore(new URL('/dashboard', url));
}

/** 307 redirect with `Cache-Control: no-store`. The redirect response carries
 *  the freshly-issued session Set-Cookie; an intermediary cache replaying it
 *  would replay the cookie too. */
function redirectNoStore(target: URL): NextResponse {
  const res = NextResponse.redirect(target);
  res.headers.set('Cache-Control', 'no-store');
  return res;
}

function isConsumedTokenConflict(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const maybe = err as { code?: unknown; meta?: { modelName?: unknown; target?: unknown } };
  if (maybe.code !== 'P2002') return false;
  if (maybe.meta?.modelName === 'MagicLinkConsumed') return true;
  const target = maybe.meta?.target;
  return Array.isArray(target) && target.includes('signatureHash');
}
