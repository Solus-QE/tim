import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({
  displayName: z
    .string()
    .transform((v) => v.trim())
    .pipe(z.string().min(1, 'Display name is required').max(120)),
  accreditedSelfDeclared: z.boolean(),
});

const RL = { limit: 10, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'investor:upsert',
    identifier: clientIdFromRequest(req, user.id),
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

  try {
    await prisma.investorProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        displayName: parsed.data.displayName,
        // Self-declared maps to "pending" — we don't grant `verified` without
        // a real KYC partner (Parallel Markets).
        accreditedStatus: parsed.data.accreditedSelfDeclared ? 'pending' : 'unverified',
      },
      update: {
        displayName: parsed.data.displayName,
        accreditedStatus: parsed.data.accreditedSelfDeclared ? 'pending' : 'unverified',
      },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('investor onboarding failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not save investor profile' },
      { status: 500 },
    );
  }
}
