import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { EngineHttpError, placePaperOrder } from '@/lib/engine';
import { derivePaperAccount, type LedgerFill } from '@/lib/paper';

const Body = z
  .object({
    symbol: z
      .string()
      .min(1)
      .max(12)
      .transform((s) => s.trim().toUpperCase())
      .pipe(z.string().regex(/^[A-Z][A-Z0-9.]{0,11}$/, 'Invalid symbol')),
    side: z.enum(['buy', 'sell']),
    type: z.enum(['market', 'limit']).default('market'),
    qty: z.number().positive().max(10_000_000),
    limitPrice: z.number().positive().max(1_000_000_000).optional(),
  })
  .refine((b) => b.type !== 'limit' || b.limitPrice !== undefined, {
    message: 'limitPrice is required for limit orders',
    path: ['limitPrice'],
  });

const RL = { limit: 60, windowMs: 60_000 } as const;
// Float tolerance for the under-lock re-check (the engine already did the exact
// Decimal check; this only catches a *material* change from a concurrent order).
const EPS = 1e-6;

/** Thrown inside the persist transaction when the authoritative re-check fails;
 *  mapped to a 409 so the user can retry. */
class OrderConflict extends Error {}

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
  const { symbol, side, type, qty, limitPrice } = parsed.data;

  // 5. Only a trader (with a profile) runs a desk; investors mirror, they don't
  //    place orders.
  const trader = await prisma.traderProfile.findUnique({ where: { userId: user.id } });
  if (!trader) {
    return NextResponse.json(
      { ok: false, error: 'Create a trader profile before opening a paper desk.' },
      { status: 400 },
    );
  }

  // 6. Ensure the trader's paper desk exists (default $100K notional, the base
  //    the mirror ratio assumes).
  const desk = await prisma.paperAccount.upsert({
    where: { userId_traderId_kind: { userId: user.id, traderId: trader.id, kind: 'trader' } },
    create: { userId: user.id, traderId: trader.id, kind: 'trader' },
    update: {},
  });

  // 7. Price the order in the engine (market fill or accepted pending limit).
  //    No DB lock is held across this network call - the authoritative
  //    funds/oversell re-check happens under the desk lock below.
  let result;
  try {
    result = await placePaperOrder({
      traderSlug: trader.publicSlug,
      symbol,
      side,
      type,
      qty: String(qty),
      limitPrice: limitPrice != null ? String(limitPrice) : null,
    });
  } catch (err) {
    if (err instanceof EngineHttpError && err.status >= 400 && err.status < 500) {
      return NextResponse.json({ ok: false, error: err.detail }, { status: err.status });
    }
    console.error('paper order engine call failed', err);
    return NextResponse.json({ ok: false, error: 'Paper order failed.' }, { status: 502 });
  }

  const now = new Date();

  // 8a. Limit order: persist a pending order row; the sweep fills it later.
  if (result.status === 'pending') {
    await prisma.paperOrder.create({
      data: {
        accountId: desk.id,
        symbol,
        side,
        type: 'limit',
        qty: String(qty),
        limitPrice: limitPrice != null ? String(limitPrice) : null,
        status: 'pending',
        priceSource: result.source,
      },
    });
    return NextResponse.json(
      { ok: true, status: 'pending', order: { symbol, side, type: 'limit', qty, limitPrice } },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // 8b. Market fill: persist the order + trader fill + every mirror fill in one
  //     transaction, under a row lock on the desk so concurrent orders for this
  //     desk serialize (no double-spend / oversell race).
  const fillPrice = Number(result.fill_price);
  const traderFillOut = result.trader_fill;
  if (!traderFillOut) {
    return NextResponse.json({ ok: false, error: 'Paper order failed.' }, { status: 502 });
  }
  try {
    await prisma.$transaction(async (tx) => {
      // Lock the desk row; concurrent submissions block here until we commit.
      await tx.$queryRaw`SELECT id FROM paper_accounts WHERE id = ${desk.id} FOR UPDATE`;

      // Re-derive cash / held from the locked ledger and re-validate. The engine
      // priced against the pre-lock ledger; this catches a concurrent order that
      // would make this fill overspend or oversell.
      const fillRows = await tx.paperFill.findMany({
        where: { accountId: desk.id },
        orderBy: [{ filledAt: 'asc' }, { createdAt: 'asc' }],
        select: { symbol: true, side: true, qty: true, price: true, realizedPnlUsd: true },
      });
      const ledger: LedgerFill[] = fillRows.map((f) => ({
        symbol: f.symbol,
        side: f.side as 'buy' | 'sell',
        qty: Number(f.qty),
        price: Number(f.price),
        realizedPnlUsd: Number(f.realizedPnlUsd),
      }));
      const snap = derivePaperAccount(Number(desk.startingEquityUsd), ledger);
      if (side === 'buy') {
        if (snap.cash + EPS < qty * fillPrice) {
          throw new OrderConflict('Insufficient paper cash after a concurrent order. Try again.');
        }
      } else {
        const held = snap.positions.find((p) => p.symbol === symbol)?.qty ?? 0;
        if (held + EPS < qty) {
          throw new OrderConflict(`Position changed: you hold ${held} ${symbol}. Try again.`);
        }
      }

      await tx.paperOrder.create({
        data: {
          accountId: desk.id,
          symbol,
          side,
          type: 'market',
          qty: String(qty),
          status: 'filled',
          priceSource: result.source,
          filledPrice: result.fill_price,
          filledQty: traderFillOut.qty,
          filledAt: now,
        },
      });
      const traderFill = await tx.paperFill.create({
        data: {
          accountId: desk.id,
          symbol,
          side,
          qty: traderFillOut.qty,
          price: traderFillOut.price,
          filledAt: now,
          source: result.source,
          realizedPnlUsd: traderFillOut.realized_pnl_usd,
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
  } catch (err) {
    if (err instanceof OrderConflict) {
      return NextResponse.json({ ok: false, error: err.message }, { status: 409 });
    }
    console.error('paper order persist failed', err);
    return NextResponse.json({ ok: false, error: 'Paper order failed.' }, { status: 500 });
  }

  return NextResponse.json(
    {
      ok: true,
      status: 'filled',
      source: result.source,
      fill: {
        symbol,
        side,
        qty: traderFillOut.qty,
        price: result.fill_price,
        realizedPnlUsd: traderFillOut.realized_pnl_usd,
      },
      mirrorCount: result.mirror_count,
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
