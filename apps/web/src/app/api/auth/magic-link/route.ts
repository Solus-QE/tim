/**
 * POST /api/auth/magic-link — request a one-time sign-in link.
 *
 * Returns 200 regardless of whether the email is known to us; this avoids
 * email-enumeration via response timing or status code. The link itself
 * (or its absence) is the verification mechanism, not the API response.
 *
 * The verification page sits at /sign-in/verify?token=... (handled by
 * `GET /api/auth/magic-link/redeem`).
 */

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { deliverMagicLink, issueMagicLinkToken, type MagicLinkRole } from '@/lib/magic-link';

const Body = z.object({
  email: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.string().email().max(254)),
  role: z.enum(['trader', 'investor']),
});

// Very tight — requesting magic links is the email-spam attack surface.
const RL = { limit: 5, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const rl = rateLimit({
    bucket: 'auth:magic-link:request',
    identifier: clientIdFromRequest(req),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 },
    );
  }
  const { email, role } = parsed.data;

  const token = issueMagicLinkToken(email, role as MagicLinkRole);
  // Anchor the magic-link URL to the configured public origin and ONLY the
  // configured public origin in production. Falling back to request-supplied
  // headers (Origin / Host) is a host-header-injection vector: an attacker
  // who controls the Host header (or sends a same-origin-looking forged
  // request) could otherwise mint a link to `https://attacker.com/...` that
  // carries a token bound to the victim's email, then phish the victim into
  // clicking it. Production must always anchor to the canonical host.
  const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '');
  let origin: string;
  if (configured) {
    origin = configured;
  } else if (process.env.NODE_ENV === 'production') {
    // Fail closed in production rather than trust a request header.
    console.error('[magic-link] NEXT_PUBLIC_APP_URL is not set in production; refusing to mint link');
    return NextResponse.json(
      {
        ok: false,
        error: 'Sign-in is temporarily unavailable. Please try again shortly.',
      },
      { status: 500 },
    );
  } else {
    // Dev / preview only: fall back to the request's own origin so a
    // developer can click the link from their machine without configuring
    // an external URL. This branch is gated on NODE_ENV !== 'production'.
    origin =
      req.headers.get('origin') ||
      `http://${req.headers.get('host') ?? 'localhost:3000'}`;
  }
  const link = `${origin}/sign-in/verify?token=${encodeURIComponent(token)}`;

  try {
    await deliverMagicLink(email, link);
  } catch (err) {
    console.error('magic link delivery failed', err);
    // Don't surface delivery failures to the caller; the legitimate user
    // will retry, and the attacker shouldn't get a successful timing signal.
  }

  // Always 200. The response body is intentionally generic.
  const response: { ok: true; devLink?: string } = { ok: true };
  if (process.env.NODE_ENV !== 'production') {
    // Dev convenience: surface the link in the response so the local dev flow
    // works without watching server logs. Stripped in production.
    response.devLink = link;
  }
  return NextResponse.json(response, { headers: { 'Cache-Control': 'no-store' } });
}
