import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { mirrorRatio, seedMirrorFills } from '@/lib/paper-mirror';

const Body = z.object({
  traderSlug: z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, 'Invalid trader slug'),
  // Paper allocation. Integer USD (Decimal column; no floats). $1K–$100M.
  amountUsd: z.number().int().min(1_000).max(100_000_000),
});

const RL = { limit: 20, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();
  const { user } = await requireSession();
  const rl = rateLimit({ bucket: 'paper:invest', identifier: clientIdFromRequest(req, user.id), ...RL });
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
  const { traderSlug, amountUsd } = parsed.data;

  const trader = await prisma.traderProfile.findUnique({ where: { publicSlug: traderSlug } });
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'Trader not found.' }, { status: 404 });
  }

  // A paper mirror account is the active (simulated) subscription. One per
  // (investor, trader). Idempotent: re-investing returns the existing account
  // rather than resizing it mid-stream (resizing would desync the scaled ledger).
  const existing = await prisma.paperAccount.findUnique({
    where: { userId_traderId_kind: { userId: user.id, traderId: trader.id, kind: 'investor' } },
  });
  if (existing) {
    return NextResponse.json(
      { ok: true, alreadyInvested: true, redirect: `/dashboard/paper/${traderSlug}` },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // A mirror is exactly proportional to the desk from inception. If the desk
  // already has fills (the trader traded before this investor joined), seed the
  // new mirror with the desk's history scaled by the ratio so its ledger equals
  // `desk x ratio`. That keeps the engine's proportional fills correct going
  // forward and makes every number derived in lib/paper.ts reconcile. A flat
  // desk (or no desk yet) seeds nothing — the common case is unchanged.
  const desk = await prisma.paperAccount.findFirst({
    where: { traderId: trader.id, kind: 'trader' },
    select: { id: true, startingEquityUsd: true },
  });
  const deskFills = desk
    ? await prisma.paperFill.findMany({
        where: { accountId: desk.id },
        orderBy: [{ filledAt: 'asc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          symbol: true,
          side: true,
          qty: true,
          price: true,
          realizedPnlUsd: true,
          filledAt: true,
          source: true,
        },
      })
    : [];
  const seeds = desk
    ? seedMirrorFills(deskFills, mirrorRatio(amountUsd, desk.startingEquityUsd))
    : [];

  await prisma.$transaction(async (tx) => {
    const account = await tx.paperAccount.create({
      data: {
        userId: user.id,
        traderId: trader.id,
        kind: 'investor',
        startingEquityUsd: amountUsd,
        status: 'active',
      },
    });
    if (seeds.length > 0) {
      await tx.paperFill.createMany({
        data: seeds.map((s) => ({ accountId: account.id, ...s })),
      });
    }
  });

  return NextResponse.json(
    { ok: true, redirect: `/dashboard/paper/${traderSlug}` },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
