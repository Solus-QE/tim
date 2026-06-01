import { NextResponse } from 'next/server';
import { z } from 'zod';
import { setSessionCookie, upsertUser } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { burnPasswordHash, PASSWORD_MAX_LENGTH, verifyPassword } from '@/lib/password';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { directSignInAllowed } from '@/lib/route-guards';
import { decryptTotpSecret, verifyTotpCode } from '@/lib/totp';

const Body = z.object({
  email: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.string().email().max(254)),
  password: z.string().max(PASSWORD_MAX_LENGTH).optional(),
  twoFactorCode: z.string().max(24).optional(),
  role: z.enum(['trader', 'investor']).optional(),
  devDirect: z.boolean().optional(),
});

// Cap unauthenticated requests so an attacker can't spam-create users or
// brute-force passwords. 10/minute per IP is generous for a real human.
const RL = { limit: 10, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const clientId = clientIdFromRequest(req);
  const rl = rateLimit({
    bucket: 'auth:sign-in',
    identifier: clientId,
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
  const { email, password, role, devDirect, twoFactorCode } = parsed.data;

  if (!password && devDirect) {
    return directDevSignIn(email, role, req, clientId);
  }

  if (!password) {
    return invalidCredentials();
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      include: { totpCredential: true },
    });

    if (!user?.passwordHash || !user.emailVerifiedAt) {
      await burnPasswordHash(password);
      return invalidCredentials();
    }

    const passwordOk = await verifyPassword(password, user.passwordHash);
    if (!passwordOk) {
      return invalidCredentials();
    }

    if (user.totpCredential?.enabledAt) {
      if (!twoFactorCode) {
        return NextResponse.json(
          {
            ok: false,
            requiresTwoFactor: true,
            error: 'Enter your six-digit authenticator code.',
          },
          { status: 401, headers: { 'Cache-Control': 'no-store' } },
        );
      }

      const secret = decryptTotpSecret(user.totpCredential.secretCiphertext);
      if (!secret) {
        console.error('2FA secret could not be decrypted', { userId: user.id });
        return NextResponse.json(
          { ok: false, error: 'Could not verify this sign-in.' },
          { status: 500, headers: { 'Cache-Control': 'no-store' } },
        );
      }
      const verified = verifyTotpCode(secret, twoFactorCode, {
        minCounterExclusive: user.totpCredential.lastUsedCounter,
      });
      if (!verified) {
        return invalidCredentials();
      }
      await prisma.totpCredential.update({
        where: { userId: user.id },
        data: { lastUsedCounter: verified.counter },
      });
    }

    await setSessionCookie(user.id, {
      userAgent: req.headers.get('user-agent'),
      ipHash: clientId,
    });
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

async function directDevSignIn(
  email: string,
  role: 'trader' | 'investor' | undefined,
  req: Request,
  clientId: string,
): Promise<NextResponse> {
  if (
    !directSignInAllowed({
      nodeEnv: process.env.NODE_ENV,
      allowDirectSignIn: process.env.ALLOW_DIRECT_SIGNIN,
    })
  ) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Direct sign-in is disabled. Use email/password or a magic link.',
      },
      { status: 403 },
    );
  }
  if (!role) {
    return NextResponse.json(
      { ok: false, error: 'Role is required for dev direct sign-in.' },
      { status: 400 },
    );
  }
  const user = await upsertUser(email, role);
  await setSessionCookie(user.id, {
    userAgent: req.headers.get('user-agent'),
    ipHash: clientId,
  });
  return NextResponse.json(
    { ok: true, redirect: '/dashboard' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

function invalidCredentials(): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: 'Email, password, or two-factor code is incorrect.',
    },
    { status: 401, headers: { 'Cache-Control': 'no-store' } },
  );
}
