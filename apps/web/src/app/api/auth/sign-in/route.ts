import { NextResponse } from 'next/server';
import { z } from 'zod';
import { setSessionCookie, upsertUser } from '@/lib/auth';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { directSignInAllowed } from '@/lib/route-guards';

const Body = z.object({
  email: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.string().email().max(254)),
  role: z.enum(['trader', 'investor']),
});

// Cap unauthenticated requests so an attacker can't spam-create users.
// 10/minute per IP is generous for a real human filling a sign-in form.
const RL = { limit: 10, windowMs: 60_000 } as const;

/**
 * Dev/pre-launch sign-in: email + role.
 *
 * Production should:
 *   - Send a magic-link via email (Resend or Postmark)
 *   - OR delegate to Clerk / NextAuth
 *
 * Today we just trust the email. That's acceptable for the waitlist and
 * non-binding LOI surface but MUST harden before this auth has access to
 * any money-moving capability.
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  // Hard-disable the direct (no-link-verification) sign-in path in production.
  // The magic-link path proves the caller controls the inbox; the direct
  // path trusts the email field verbatim. Acceptable for dev/preview, not
  // for prod — the operator must explicitly set ALLOW_DIRECT_SIGNIN=1 to
  // override (use case: pre-launch internal demos on the production build).
  if (
    !directSignInAllowed({
      nodeEnv: process.env.NODE_ENV,
      allowDirectSignIn: process.env.ALLOW_DIRECT_SIGNIN,
    })
  ) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'Direct sign-in is disabled in production. Use the magic-link option.',
      },
      { status: 403 },
    );
  }

  const rl = rateLimit({
    bucket: 'auth:sign-in',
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

  try {
    const user = await upsertUser(email, role);
    await setSessionCookie(user.id);
    // `no-store` is important here: the response body contains a redirect
    // hint and the response headers carry the Set-Cookie for the new
    // session. An intermediary cache (CDN, browser back-button cache, etc.)
    // must never replay either of those.
    return NextResponse.json(
      { ok: true, redirect: '/dashboard' },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    console.error('sign-in failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not sign in' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
