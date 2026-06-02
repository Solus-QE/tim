import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { EngineHttpError, placePaperOrder } from '@/lib/engine';

const Body = z.object({
  symbol: z
    .string()
    .min(1)
    .max(12)
    .transform((s) => s.trim().toUpperCase())
    .pipe(z.string().regex(/^[A-Z][A-Z0-9.]{0,11}$/, 'Invalid symbol')),
  side: z.enum(['buy', 'sell']),
  qty: z.number().positive().max(10_000_000),
});

const RL = { limit: 60, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  // 1. CSRF.
  if (!isSameOrigin(req)) return originRejectedResponse();
  // 2. Auth.
  const { user } = await requireSession();
  // 3. Rate limit.
  const rl = rateLimit({ bucket: 'paper:order', identifier: clientIdFromRequest(req, user.id), ...RL });
  if (!rl.ok) return rateLimitResponse(rl);

  // 4. Validate.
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
  const { symbol, side, qty } = parsed.data;

  // 5. The caller must have a trader profile to run a desk.
  const trader = await prisma.traderProfile.findUnique({ where: { userId: user.id } });
  if (!trader) {
    return NextResponse.json(
      { ok: false, error: 'Create a trader profile before opening a paper desk.' },
      { status: 400 },
    );
  }

  // 6. Ensure the trader's paper desk exists (default $100K notional — the base
  //    the mirror ratio assumes). Web owns DB writes, so the desk is created here.
  const desk = await prisma.paperAccount.upsert({
    where: { userId_traderId_kind: { userId: user.id, traderId: trader.id, kind: 'trader' } },
    create: { userId: user.id, traderId: trader.id, kind: 'trader' },
    update: {},
  });

  // 7. Compute the fill + mirror fills in the engine (paper only).
  let result;
  try {
    result = await placePaperOrder({
      traderSlug: trader.publicSlug,
      symbol,
      side,
      qty: String(qty),
    });
  } catch (err) {
    if (err instanceof EngineHttpError && err.status >= 400 && err.status < 500) {
      return NextResponse.json({ ok: false, error: err.detail }, { status: err.status });
    }
    console.error('paper order engine call failed', err);
    return NextResponse.json({ ok: false, error: 'Paper order failed.' }, { status: 502 });
  }

  // 8. Persist the trader fill + every mirror fill in one transaction; mirror
  //    fills reference the trader fill via originFillId.
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const traderFill = await tx.paperFill.create({
      data: {
        accountId: desk.id,
        symbol,
        side,
        qty: result.trader_fill.qty,
        price: result.trader_fill.price,
        filledAt: now,
        source: result.source,
        realizedPnlUsd: result.trader_fill.realized_pnl_usd,
      },
    });
    if (result.mirror_fills.length > 0) {
      await tx.paperFill.createMany({
        data: result.mirror_fills.map((m) => ({
          accountId: m.account_id,
          symbol,
          side,
          qty: m.qty,
          price: m.price,
          filledAt: now,
          source: result.source,
          realizedPnlUsd: m.realized_pnl_usd,
          originFillId: traderFill.id,
        })),
      });
    }
  });

  return NextResponse.json(
    {
      ok: true,
      source: result.source,
      fill: {
        symbol,
        side,
        qty: result.trader_fill.qty,
        price: result.fill_price,
        realizedPnlUsd: result.trader_fill.realized_pnl_usd,
      },
      mirrorCount: result.mirror_count,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
