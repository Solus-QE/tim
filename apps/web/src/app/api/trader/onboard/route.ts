import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { buildChain, importFromIBKR, type ChainInputTrade } from '@/lib/engine';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

/**
 * Trader onboarding.
 *
 * The trade list is fetched server-side from IBKR using (accountId, days) —
 * the client never gets to supply trades. This is the verification thesis:
 * "we hashed exactly what the broker reported." A direct API caller (curl)
 * cannot fabricate executions because the server doesn't trust any
 * client-supplied trade array.
 *
 * The browser flow:
 *   1. Form calls /api/trader/ibkr-preview to show the trader what will be
 *      published. Preview returns (accountId, tradeCount, firstExecId,
 *      lastExecId, trades).
 *   2. Form submits to /onboard with (accountId, days, expected*) only.
 *   3. Server re-fetches from IBKR with the same (accountId, days).
 *   4. If the fresh fetch's firstExecId / lastExecId / count match what the
 *      user reviewed, we publish from the fresh fetch. If they diverged (a
 *      new trade settled between preview and submit), we reject with 409
 *      and tell the user to re-preview. Honors review semantics without
 *      ever trusting the client's array.
 */

// Slug validator: lowercase alphanumerics + single internal hyphens, no
// leading or trailing hyphen, no `--` run. The Prisma column is unique;
// what we're guarding against here is URL-confusable shapes (`-`, `--`,
// `a---b`) that would look ambiguous on a public profile URL.
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const Body = z.object({
  displayName: z.string().min(2).max(120),
  bio: z.string().max(1000),
  strategyDescription: z.string().max(4000),
  publicSlug: z
    .string()
    .min(3)
    .max(60)
    .regex(SLUG_RE, 'Use lowercase letters, numbers, and single internal hyphens.'),
  performanceFeeShare: z.number().min(0.05).max(0.5),
  // IBKR fetch parameters — these drive the server-side re-fetch.
  ibkrAccountId: z
    .string()
    .max(64)
    // IBKR account IDs are alphanumeric (e.g. DU1234567, U1234567). Constrain
    // the alphabet so a forged account id can't smuggle separator-like bytes
    // into anything downstream.
    .regex(/^[A-Za-z0-9_-]*$/, 'Account ids must be alphanumeric')
    .optional(),
  days: z.number().int().min(1).max(365 * 2),
  // Review snapshot: what the user saw in the preview. Used to detect drift
  // between preview and submit and refuse to publish a chain over data the
  // user didn't actually approve.
  expectedTradeCount: z.number().int().min(1).max(10_000),
  expectedFirstExecId: z.string().max(128),
  expectedLastExecId: z.string().max(128),
});

const RL = { limit: 5, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'trader:onboard',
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
  const input = parsed.data;

  // Slug must be unique.
  const slugExists = await prisma.traderProfile.findUnique({
    where: { publicSlug: input.publicSlug },
  });
  if (slugExists) {
    return NextResponse.json(
      { ok: false, error: 'That public slug is already taken. Pick another.' },
      { status: 409 },
    );
  }

  const existingForUser = await prisma.traderProfile.findUnique({ where: { userId: user.id } });
  if (existingForUser) {
    return NextResponse.json(
      { ok: false, error: 'You already have a trader profile.' },
      { status: 409 },
    );
  }

  // Server-side re-fetch from IBKR. The client never supplied a trade list;
  // we go straight to the broker.
  let imported;
  try {
    imported = await importFromIBKR({
      accountId: input.ibkrAccountId,
      days: input.days,
    });
  } catch (err) {
    console.error('onboard ibkr re-fetch failed', err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? `Could not fetch from IBKR: ${err.message}`
            : 'Could not fetch from IBKR.',
      },
      { status: 502 },
    );
  }

  const trades = imported.trades;
  if (trades.length === 0) {
    return NextResponse.json(
      { ok: false, error: 'No trades found for that account in the lookback window.' },
      { status: 409 },
    );
  }

  // Drift check: the server's fresh fetch should match the user's preview.
  // If a new trade settled between preview and submit, refuse rather than
  // silently include it — the user reviewed and approved a specific snapshot.
  const firstExecId = trades[0]!.ibkr_exec_id;
  const lastExecId = trades[trades.length - 1]!.ibkr_exec_id;
  const driftDetected =
    trades.length !== input.expectedTradeCount ||
    firstExecId !== input.expectedFirstExecId ||
    lastExecId !== input.expectedLastExecId;
  if (driftDetected) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'Your IBKR account has new activity since you reviewed. Re-fetch trades and try again.',
        // Surface the diff so the client can re-preview deterministically.
        actual: {
          tradeCount: trades.length,
          firstExecId,
          lastExecId,
        },
      },
      { status: 409 },
    );
  }

  // Build the chain from the server-fetched trades.
  let chain;
  try {
    chain = await buildChain(trades as ChainInputTrade[]);
  } catch (err) {
    console.error('engine build failed', err);
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? `Engine could not build chain: ${err.message}`
            : 'Engine could not build chain.',
      },
      { status: 502 },
    );
  }

  // Persist atomically.
  try {
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      const trader = await tx.traderProfile.create({
        data: {
          userId: user.id,
          publicSlug: input.publicSlug,
          displayName: input.displayName,
          bio: input.bio,
          strategyDescription: input.strategyDescription,
          performanceFeeShare: input.performanceFeeShare,
          status: 'pending_verification',
          isDemoSeed: false,
        },
      });

      // Engine's chain.hashes already lines up with the sort order it used
      // internally. Re-sort identically here so the persisted chain_index
      // matches the engine's hash[i] -> trade[i] mapping exactly.
      const sortedTrades = [...trades]
        .map((t, i) => ({ t, originalIndex: i }))
        .sort((a, b) => {
          const at = new Date(a.t.executed_at).getTime();
          const bt = new Date(b.t.executed_at).getTime();
          if (at !== bt) return at - bt;
          const aid = a.t.ibkr_exec_id ?? '';
          const bid = b.t.ibkr_exec_id ?? '';
          if (aid !== bid) return aid < bid ? -1 : 1;
          return a.originalIndex - b.originalIndex;
        })
        .map(({ t }) => t);

      await tx.trade.createMany({
        data: sortedTrades.map((t, i) => ({
          traderId: trader.id,
          chainIndex: i,
          hash: chain.hashes[i]!.hash,
          prevHash: chain.hashes[i]!.prev_hash,
          instrument: t.instrument,
          side: t.side,
          qty: t.qty,
          price: t.price,
          executedAt: new Date(t.executed_at),
          ibkrExecId: t.ibkr_exec_id ?? null,
          ibkrAccount: t.ibkr_account ?? null,
          recordedAt: now,
        })),
      });

      await tx.verificationAnchor.create({
        data: {
          traderId: trader.id,
          rootHash: chain.root_hash,
          tradeRangeStart: 0,
          tradeRangeEnd: chain.chain_length - 1,
          otsProof: chain.anchor_proof_b64,
          confirmed: chain.anchor_confirmed,
        },
      });

      await tx.performanceSnapshot.create({
        data: {
          traderId: trader.id,
          asOf: now,
          equity: chain.metrics.ending_equity,
          sharpe: chain.metrics.sharpe ?? null,
          sortino: chain.metrics.sortino ?? null,
          maxDrawdown: chain.metrics.max_drawdown,
          totalReturn: chain.metrics.total_return,
          monthlyReturn: chain.metrics.monthly_return ?? null,
          winRate: chain.metrics.win_rate ?? null,
          tradeCount: chain.metrics.trade_count,
        },
      });
    });

    return NextResponse.json({
      ok: true,
      slug: input.publicSlug,
      rootHash: chain.root_hash,
      chainLength: chain.chain_length,
      status: 'pending_verification',
    });
  } catch (err) {
    console.error('trader onboarding write failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not save trader profile.' },
      { status: 500 },
    );
  }
}
