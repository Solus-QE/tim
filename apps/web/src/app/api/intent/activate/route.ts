import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({
  traderSlug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Invalid trader slug'),
});

const RL = { limit: 20, windowMs: 60_000 } as const;

/**
 * Promote an existing `interest` intent to `active` (a subscription).
 *
 * Pre-license, "active" doesn't move money — it's a simulation subscription
 * that drives the mirror dashboard. The user-facing copy keeps this honest:
 * "you'd allocate $X if we were live; here's what would have happened."
 *
 * Requires: signed-in user with an investor profile, accredited status not
 * unverified, and an existing `interest` intent to upgrade.
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'intent:activate',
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
  const { traderSlug } = parsed.data;

  const investor = await prisma.investorProfile.findUnique({ where: { userId: user.id } });
  if (!investor) {
    return NextResponse.json(
      { ok: false, error: 'You need an investor profile first.', redirect: '/dashboard/investor/onboarding' },
      { status: 409 },
    );
  }
  if (investor.accreditedStatus === 'unverified') {
    return NextResponse.json(
      { ok: false, error: 'Confirm your accredited status first.', redirect: '/dashboard/investor/onboarding' },
      { status: 409 },
    );
  }

  const trader = await prisma.traderProfile.findUnique({ where: { publicSlug: traderSlug } });
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'Trader not found.' }, { status: 404 });
  }

  const existing = await prisma.allocationIntent.findUnique({
    where: { investorId_traderId: { investorId: investor.id, traderId: trader.id } },
  });
  if (!existing) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'Express interest with an amount first, then activate the subscription from there.',
      },
      { status: 409 },
    );
  }
  if (existing.status === 'withdrawn' || existing.status === 'closed') {
    return NextResponse.json(
      { ok: false, error: 'This intent is closed. Express interest again to reactivate.' },
      { status: 409 },
    );
  }

  try {
    await prisma.allocationIntent.update({
      where: { id: existing.id },
      data: { status: 'active' },
    });
    return NextResponse.json({ ok: true, redirect: `/dashboard/mirror/${traderSlug}` });
  } catch (err) {
    console.error('intent activate failed', err);
    return NextResponse.json({ ok: false, error: 'Could not activate.' }, { status: 500 });
  }
}
