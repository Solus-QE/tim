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
import {
  buildMagicLinkUrl,
  deliverMagicLink,
  issueMagicLinkToken,
  type MagicLinkRole,
} from '@/lib/magic-link';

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
  const link = buildMagicLinkUrl(req, token);
  if (!link) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Sign-in is temporarily unavailable. Please try again shortly.',
      },
      { status: 500 },
    );
  }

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
