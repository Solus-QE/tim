/**
 * Public verification-proof export.
 *
 * Returns the trader's full chain as JSON: every trade, every hash, the
 * latest anchor, and the OpenTimestamps proof (base64). A third party can
 * download this file and re-derive the chain locally to confirm.
 *
 * Public on purpose — independent verifiability is the product. No auth,
 * no session, no CSRF. We do rate-limit, mostly to prevent scraping of all
 * traders from one box.
 */

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { verifyTrader } from '@/lib/engine';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';

const RL = { limit: 60, windowMs: 60_000 } as const;

// Trader slugs at create-time are constrained to /^[a-z0-9-]+$/; this is
// belt-and-suspenders defence-in-depth so even a future schema change or a
// malformed DB row can't inject CR/LF into the Content-Disposition header.
// Anything outside the allow-list collapses to "trader".
function safeFilenameFromSlug(slug: string): string {
  const cleaned = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80);
  return cleaned || 'trader';
}

export async function GET(
  req: Request,
  ctx: { params: Promise<{ slug: string }> },
) {
  const { slug } = await ctx.params;

  const rl = rateLimit({
    bucket: 'verify:export',
    identifier: clientIdFromRequest(req),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  const trader = await prisma.traderProfile.findUnique({
    where: { publicSlug: slug },
    include: {
      verificationAnchors: { orderBy: { anchoredAt: 'asc' } },
    },
  });
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'Trader not found.' }, { status: 404 });
  }

  let result;
  try {
    result = await verifyTrader(slug);
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'engine unavailable',
      },
      { status: 502 },
    );
  }

  // Schema documented inline so a third-party verifier knows the exact contract.
  // Versioned so we can extend it without breaking older tooling.
  const payload = {
    schema: 'tim-verification-export/v1',
    generatedAt: new Date().toISOString(),
    trader: {
      slug: trader.publicSlug,
      displayName: trader.displayName,
      isDemoSeed: trader.isDemoSeed,
    },
    chain: {
      length: result.chain_length,
      rootHash: result.root_hash,
      isValid: result.is_valid,
      firstMismatchIndex: result.first_mismatch_index,
      // Each trade as a flat record. Re-deriving the chain in any language is:
      //   hash[i] = SHA-256(canonical_repr(trade[i]) || (i==0 ? GENESIS : hash[i-1]))
      // canonical_repr is documented in apps/engine/engine/verification/hash_chain.py.
      trades: result.trades.map((t) => ({
        chainIndex: t.chain_index,
        instrument: t.instrument,
        side: t.side,
        qty: t.qty,
        price: t.price,
        executedAt: t.executed_at,
        hash: t.hash,
      })),
    },
    anchors: trader.verificationAnchors.map((a) => ({
      rootHash: a.rootHash,
      tradeRangeStart: a.tradeRangeStart,
      tradeRangeEnd: a.tradeRangeEnd,
      otsProofBase64: a.otsProof,
      anchoredAt: a.anchoredAt.toISOString(),
      confirmed: a.confirmed,
      confirmedAt: a.confirmedAt?.toISOString() ?? null,
    })),
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      // Encourage download — the file is the verification artifact.
      'Content-Disposition': `attachment; filename="${safeFilenameFromSlug(slug)}-verification.json"`,
      'Cache-Control': 'public, max-age=30, s-maxage=30',
    },
  });
}
