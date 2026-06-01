import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { decryptTotpSecret, verifyTotpCode } from '@/lib/totp';

const Body = z.object({
  password: z.string().optional(),
  code: z.string().max(24),
});

const RL = { limit: 6, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();
  const session = await requireSession();

  const rl = rateLimit({
    bucket: 'account:2fa:disable',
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

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: { totpCredential: true },
  });
  if (!user?.totpCredential?.enabledAt) {
    return NextResponse.json(
      { ok: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  if (user.passwordHash) {
    if (!parsed.data.password) {
      return NextResponse.json(
        { ok: false, error: 'Password is required to disable 2FA.' },
        { status: 400 },
      );
    }
    const passwordOk = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!passwordOk) {
      return NextResponse.json(
        { ok: false, error: 'Password or code is incorrect.' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  }

  const secret = decryptTotpSecret(user.totpCredential.secretCiphertext);
  if (!secret) {
    console.error('2FA disable secret could not be decrypted', { userId: user.id });
    return NextResponse.json(
      { ok: false, error: 'Could not disable two-factor authentication.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  const verified = verifyTotpCode(secret, parsed.data.code, {
    minCounterExclusive: user.totpCredential.lastUsedCounter,
  });
  if (!verified) {
    return NextResponse.json(
      { ok: false, error: 'Password or code is incorrect.' },
      { status: 401, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  await prisma.$transaction([
    prisma.totpCredential.delete({ where: { userId: user.id } }),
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
