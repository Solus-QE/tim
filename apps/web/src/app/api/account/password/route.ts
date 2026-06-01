import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { hashPassword, passwordPolicyError, verifyPassword } from '@/lib/password';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { z } from 'zod';

const Body = z.object({
  currentPassword: z.string().optional(),
  newPassword: z.string(),
});

const RL = { limit: 6, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();
  const session = await requireSession();

  const rl = rateLimit({
    bucket: 'account:password',
    identifier: clientIdFromRequest(req, session.user.id),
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

  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Account not found' }, { status: 404 });
  }
  if (!user.emailVerifiedAt) {
    return NextResponse.json(
      { ok: false, error: 'Verify your email with a magic link before setting a password.' },
      { status: 403 },
    );
  }

  const { currentPassword, newPassword } = parsed.data;
  const policyError = passwordPolicyError(newPassword);
  if (policyError) {
    return NextResponse.json({ ok: false, error: policyError }, { status: 400 });
  }

  if (user.passwordHash) {
    if (!currentPassword) {
      return NextResponse.json(
        { ok: false, error: 'Current password is required.' },
        { status: 400 },
      );
    }
    const currentOk = await verifyPassword(currentPassword, user.passwordHash);
    if (!currentOk) {
      return NextResponse.json(
        { ok: false, error: 'Current password is incorrect.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordSetAt: new Date() },
    }),
    prisma.userSession.updateMany({
      where: {
        userId: user.id,
        id: { not: session.sessionId },
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    }),
  ]);

  return NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
