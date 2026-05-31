/**
 * Trader self-service toggle for adversarial resilience testing.
 *
 * When opted out, the `/stress/resilience` surface is suppressed for this
 * trader — the web hides it and the engine refuses it (403). Trader-only:
 * keyed to the signed-in user's own trader profile, never another's.
 */

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({ optOut: z.boolean() });

const RL = { limit: 30, windowMs: 60_000 } as const;

/** POST { optOut: boolean } — set the caller's own adversarial-testing opt-out. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'trader:resilience-opt-out',
    identifier: clientIdFromRequest(req, user.id),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 },
    );
  }

  const trader = await prisma.traderProfile.findUnique({ where: { userId: user.id } });
  if (!trader) {
    return NextResponse.json(
      {
        ok: false,
        error: 'You need a trader profile first.',
        redirect: '/dashboard/trader/onboarding',
      },
      { status: 409 },
    );
  }

  try {
    await prisma.traderProfile.update({
      where: { id: trader.id },
      data: { adversarialOptOut: parsed.data.optOut },
    });
    return NextResponse.json({ ok: true, optOut: parsed.data.optOut });
  } catch (err) {
    console.error('resilience opt-out update failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not update setting.' },
      { status: 500 },
    );
  }
}
