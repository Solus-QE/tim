import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { buildChain, type ChainInputTrade } from '@/lib/engine';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({
  displayName: z.string().min(2).max(120),
  bio: z.string().max(1000),
  strategyDescription: z.string().max(4000),
  publicSlug: z
    .string()
    .min(3)
    .max(60)
    .regex(/^[a-z0-9-]+$/, 'Use lowercase letters, numbers, and hyphens only.'),
  performanceFeeShare: z.number().min(0.05).max(0.5),
  trades: z
    .array(
      z.object({
        instrument: z.string().min(1).max(32),
        side: z.enum(['buy', 'sell']),
        qty: z.string().max(40),
        price: z.string().max(40),
        executed_at: z.string().max(64),
        ibkr_exec_id: z.string().max(64).optional(),
        ibkr_account: z.string().max(64).optional(),
      }),
    )
    .min(1)
    .max(10_000),
});

// Trader onboarding is the most expensive single endpoint we have (hash
// chain, anchor, snapshot, transactional write of up to 10K trades). A
// real onboarding happens once per trader; anything more frequent is abuse.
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

  // Hand off to the engine for chain + metrics + anchor.
  let chain;
  try {
    chain = await buildChain(input.trades as ChainInputTrade[]);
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
          // Default to pending. An admin must approve before the trader shows
          // up in the marketplace / leaderboard. The chain itself is verifiable
          // immediately at /verify/[slug] — approval is about discoverability,
          // not trust.
          status: 'pending_verification',
          isDemoSeed: false,
        },
      });

      // Re-order trades to match the engine's chain order:
      // (executed_at, ibkr_exec_id, original_index). The engine sorts the
      // same way; if the two diverge, the persisted chain_index won't line up
      // with the engine's hash list and verification will silently fail.
      const sortedTrades = [...input.trades]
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
