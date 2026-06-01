import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import {
  buildOtpAuthUrl,
  encryptTotpSecret,
  formatTotpSecret,
  generateTotpSecret,
} from '@/lib/totp';

const Body = z.object({}).optional();
const RL = { limit: 5, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();
  const session = await requireSession();

  const rl = rateLimit({
    bucket: 'account:2fa:setup',
    identifier: clientIdFromRequest(req, session.user.id),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  let body: unknown = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input' }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: { totpCredential: true },
  });
  if (!user) {
    return NextResponse.json({ ok: false, error: 'Account not found' }, { status: 404 });
  }
  if (!user.emailVerifiedAt || !user.passwordHash) {
    return NextResponse.json(
      { ok: false, error: 'Set a verified email/password login before enabling 2FA.' },
      { status: 400 },
    );
  }
  if (user.totpCredential?.enabledAt) {
    return NextResponse.json(
      { ok: false, error: 'Two-factor authentication is already enabled.' },
      { status: 409 },
    );
  }

  const secret = generateTotpSecret();
  await prisma.totpCredential.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      secretCiphertext: encryptTotpSecret(secret),
    },
    update: {
      secretCiphertext: encryptTotpSecret(secret),
      enabledAt: null,
      lastUsedCounter: null,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      secret: formatTotpSecret(secret),
      otpauthUrl: buildOtpAuthUrl({ email: user.email, secret }),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
