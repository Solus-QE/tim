import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isCronAuthorized } from '@/lib/cron';
import { sweepPaperLimits, type PaperSweepDecision } from '@/lib/engine';
import { derivePaperAccount, type LedgerFill } from '@/lib/paper';

// Float tolerance for the under-lock re-check (the engine did the exact Decimal
// check; this only catches a material change from a concurrent desk order).
const EPS = 1e-6;
const RL = { limit: 30, windowMs: 60_000 } as const;

/**
 * Limit-order sweep. Server-to-server (CRON_SECRET, no session/CSRF). Asks the
 * engine which resting limits trigger at live quotes, then persists each fill
 * under a per-desk row lock with an authoritative funds/oversell re-check, and
 * marks engine-rejected orders rejected. Intended to run on an interval / cron
 * (scripts/paper-sweep.mjs) or Inngest. PAPER ONLY.
 */
export async function POST(req: Request) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }
  const rl = rateLimit({ bucket: 'paper:sweep', identifier: clientIdFromRequest(req), ...RL });
  if (!rl.ok) return rateLimitResponse(rl);

  let sweep;
  try {
    sweep = await sweepPaperLimits();
  } catch (err) {
    console.error('paper sweep engine call failed', err);
    return NextResponse.json({ ok: false, error: 'sweep failed' }, { status: 502 });
  }

  // Group actionable decisions (fills + rejects) by desk so each desk's fills
  // apply in submission order under one lock.
  const byDesk = new Map<string, PaperSweepDecision[]>();
  for (const d of sweep.decisions) {
    if (d.action === 'skip') continue;
    const arr = byDesk.get(d.account_id) ?? [];
    arr.push(d);
    byDesk.set(d.account_id, arr);
  }

  let filled = 0;
  let rejected = 0;
  const now = new Date();

  for (const [deskId, decisions] of byDesk) {
    try {
      const res = await prisma.$transaction(async (tx) => {
        let f = 0;
        let rj = 0;
        await tx.$queryRaw`SELECT id FROM paper_accounts WHERE id = ${deskId} FOR UPDATE`;
        const desk = await tx.paperAccount.findUnique({
          where: { id: deskId },
          select: { startingEquityUsd: true },
        });
        if (!desk) return { f, rj };
        const startEq = Number(desk.startingEquityUsd);
        const fillRows = await tx.paperFill.findMany({
          where: { accountId: deskId },
          orderBy: [{ filledAt: 'asc' }, { createdAt: 'asc' }],
          select: { symbol: true, side: true, qty: true, price: true, realizedPnlUsd: true },
        });
        const ledger: LedgerFill[] = fillRows.map((r) => ({
          symbol: r.symbol,
          side: r.side as 'buy' | 'sell',
          qty: Number(r.qty),
          price: Number(r.price),
          realizedPnlUsd: Number(r.realizedPnlUsd),
        }));

        for (const d of decisions) {
          if (d.action === 'reject') {
            const r = await tx.paperOrder.updateMany({
              where: { id: d.order_id, status: 'pending' },
              data: { status: 'rejected', rejectReason: d.reason ?? 'rejected' },
            });
            if (r.count > 0) rj += 1;
            continue;
          }
          // action === 'fill'
          const tf = d.trader_fill;
          if (!tf || d.fill_price == null) continue;
          const fillPrice = Number(d.fill_price);
          const qty = Number(tf.qty);

          // Re-check against the locked, in-tx ledger. On failure leave it
          // pending (a concurrent desk order changed cash/position) - the next
          // sweep retries.
          const snap = derivePaperAccount(startEq, ledger);
          if (d.side === 'buy') {
            if (snap.cash + EPS < qty * fillPrice) continue;
          } else {
            const held = snap.positions.find((p) => p.symbol === d.symbol)?.qty ?? 0;
            if (held + EPS < qty) continue;
          }

          // Status-guarded transition; 0 rows means it was canceled meanwhile.
          const upd = await tx.paperOrder.updateMany({
            where: { id: d.order_id, status: 'pending' },
            data: { status: 'filled', filledPrice: d.fill_price, filledQty: tf.qty, filledAt: now },
          });
          if (upd.count === 0) continue;

          const traderFill = await tx.paperFill.create({
            data: {
              accountId: deskId,
              symbol: d.symbol,
              side: d.side,
              qty: tf.qty,
              price: tf.price,
              filledAt: now,
              source: sweep.source,
              realizedPnlUsd: tf.realized_pnl_usd,
            },
          });
          if (d.mirror_fills.length > 0) {
            await tx.paperFill.createMany({
              data: d.mirror_fills.map((m) => ({
                accountId: m.account_id,
                symbol: d.symbol,
                side: d.side,
                qty: m.qty,
                price: m.price,
                filledAt: now,
                source: sweep.source,
                realizedPnlUsd: m.realized_pnl_usd,
                originFillId: traderFill.id,
              })),
            });
          }
          // Thread the fill into the in-tx ledger so later decisions re-derive
          // correctly.
          ledger.push({ symbol: d.symbol, side: d.side, qty, price: fillPrice, realizedPnlUsd: Number(tf.realized_pnl_usd) });
          f += 1;
        }
        return { f, rj };
      });
      filled += res.f;
      rejected += res.rj;
    } catch (err) {
      console.error('paper sweep persist failed for desk', deskId, err);
      // Continue with other desks; this desk retries on the next sweep.
    }
  }

  return NextResponse.json(
    { ok: true, swept: sweep.decisions.length, filled, rejected, source: sweep.source, marketOpen: sweep.market_open },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
