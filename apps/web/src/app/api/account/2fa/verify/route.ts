import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { decryptTotpSecret, verifyTotpCode } from '@/lib/totp';

const Body = z.object({
  code: z.string().max(24),
});

const RL = { limit: 10, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();
  const session = await requireSession();

  const rl = rateLimit({
    bucket: 'account:2fa:verify',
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

  const credential = await prisma.totpCredential.findUnique({
    where: { userId: session.user.id },
  });
  if (!credential) {
    return NextResponse.json(
      { ok: false, error: 'Start two-factor setup first.' },
      { status: 400 },
    );
  }

  const secret = decryptTotpSecret(credential.secretCiphertext);
  if (!secret) {
    console.error('2FA setup secret could not be decrypted', { userId: session.user.id });
    return NextResponse.json(
      { ok: false, error: 'Could not verify this code.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const verified = verifyTotpCode(secret, parsed.data.code, {
    minCounterExclusive: credential.lastUsedCounter,
  });
  if (!verified) {
    return NextResponse.json(
      { ok: false, error: 'That code was not accepted.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  await prisma.totpCredential.update({
    where: { userId: session.user.id },
    data: { enabledAt: new Date(), lastUsedCounter: verified.counter },
  });

  return NextResponse.json(
    { ok: true },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
