import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import {
  buildMagicLinkUrl,
  deliverMagicLink,
  issueMagicLinkToken,
  type MagicLinkRole,
} from '@/lib/magic-link';
import { hashPassword, passwordPolicyError } from '@/lib/password';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({
  email: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.string().email().max(254)),
  password: z.string(),
  role: z.enum(['trader', 'investor']),
});

const RL = { limit: 5, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const rl = rateLimit({
    bucket: 'auth:register',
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

  const { email, password, role } = parsed.data;
  const policyError = passwordPolicyError(password);
  if (policyError) {
    return NextResponse.json({ ok: false, error: policyError }, { status: 400 });
  }

  const passwordHash = await hashPassword(password);
  const now = new Date();

  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (!existing) {
      const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
      const effectiveRole = adminEmail && email === adminEmail ? 'admin' : role;
      await prisma.user.create({
        data: {
          email,
          clerkId: `email:${email}`,
          role: effectiveRole,
          passwordHash,
          passwordSetAt: now,
        },
      });
    }
  } catch (err) {
    if (!isUniqueRace(err)) {
      console.error('registration failed', err);
      return NextResponse.json(
        { ok: false, error: registrationFailureMessage(err) },
        { status: 500, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  }

  const token = issueMagicLinkToken(email, role as MagicLinkRole);
  const link = buildMagicLinkUrl(req, token);
  if (!link) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Registration is temporarily unavailable. Please try again shortly.',
      },
      { status: 500 },
    );
  }

  try {
    await deliverMagicLink(email, link);
  } catch (err) {
    console.error('registration magic-link delivery failed', err);
  }

  const response: { ok: true; devLink?: string } = { ok: true };
  if (process.env.NODE_ENV !== 'production') {
    response.devLink = link;
  }
  return NextResponse.json(response, { headers: { 'Cache-Control': 'no-store' } });
}

function isUniqueRace(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { code?: unknown }).code === 'P2002';
}

function registrationFailureMessage(err: unknown): string {
  const code = err && typeof err === 'object' ? (err as { code?: string }).code : undefined;
  if (code === 'P1000' || code === 'P1001') {
    return 'Database is unavailable. Check DATABASE_URL and make sure Postgres is running.';
  }
  if (code === 'P2021' || code === 'P2022') {
    return 'Database schema is out of date. Run the setup/migration step and try again.';
  }

  const message = err instanceof Error ? err.message : '';
  if (/unique constraint|already exists/i.test(message)) {
    return 'An account with that email already exists. Sign in instead.';
  }
  if (/connect|econnrefused|fetch failed|timeout|authentication failed/i.test(message)) {
    return 'Database is unavailable. Check DATABASE_URL and make sure Postgres is running.';
  }

  if (process.env.NODE_ENV !== 'production') {
    return `Could not create account: ${message || 'unknown server error'}`;
  }

  return 'Could not create account';
}
