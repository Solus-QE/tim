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

const RL = { limit: 30, windowMs: 60_000 } as const;

/**
 * Withdraw an investor's interest in a trader.
 *
 * Sets the intent to `withdrawn` (terminal-ish — re-expressing interest
 * creates a fresh record via /api/intent). We never delete the row so
 * the trader's "interest to date" history stays auditable.
 *
 * Signed LOIs do NOT auto-withdraw: signing was a deliberate act. We
 * mark the intent withdrawn but leave the LOI row alone — the signed
 * pdf record stands. Post-license this maps to "I'd consider this
 * trader again later but not right now."
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'intent:withdraw',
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

  const investor = await prisma.investorProfile.findUnique({ where: { userId: user.id } });
  if (!investor) {
    return NextResponse.json(
      { ok: false, error: 'You need an investor profile first.' },
      { status: 409 },
    );
  }

  const trader = await prisma.traderProfile.findUnique({
    where: { publicSlug: parsed.data.traderSlug },
  });
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'Trader not found.' }, { status: 404 });
  }

  const existing = await prisma.allocationIntent.findUnique({
    where: { investorId_traderId: { investorId: investor.id, traderId: trader.id } },
  });
  if (!existing) {
    return NextResponse.json(
      { ok: false, error: 'No interest on file for this trader.' },
      { status: 404 },
    );
  }

  try {
    await prisma.allocationIntent.update({
      where: { id: existing.id },
      data: { status: 'withdrawn' },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('intent withdraw failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not withdraw.' },
      { status: 500 },
    );
  }
}
