/**
 * Investor watchlist — star/unstar a trader.
 *
 * Lower-friction than allocation intent: no amount, no notes, no LOI.
 * Just "I want to keep an eye on this strategy." Useful for trader-side
 * demand signal even before an investor commits to a number.
 */

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({
  // Same shape constraint as trader onboarding's publicSlug regex. Belt-and
  // -suspenders since the unbounded DELETE query-string is also fed through
  // this schema.
  traderSlug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Invalid trader slug'),
});

const RL = { limit: 60, windowMs: 60_000 } as const;

async function loadContext(userId: string, slug: string) {
  const [investor, trader] = await Promise.all([
    prisma.investorProfile.findUnique({ where: { userId } }),
    prisma.traderProfile.findUnique({ where: { publicSlug: slug } }),
  ]);
  return { investor, trader };
}

/** POST = add to watchlist (idempotent). */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'watchlist:add',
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

  const { investor, trader } = await loadContext(user.id, parsed.data.traderSlug);
  if (!investor) {
    return NextResponse.json(
      {
        ok: false,
        error: 'You need an investor profile first.',
        redirect: '/dashboard/investor/onboarding',
      },
      { status: 409 },
    );
  }
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'Trader not found.' }, { status: 404 });
  }

  try {
    // Upsert: a repeat-add is a no-op rather than an error.
    await prisma.watchlistItem.upsert({
      where: { investorId_traderId: { investorId: investor.id, traderId: trader.id } },
      create: { investorId: investor.id, traderId: trader.id },
      update: {},
    });
    return NextResponse.json({ ok: true, watching: true });
  } catch (err) {
    console.error('watchlist add failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not add to watchlist.' },
      { status: 500 },
    );
  }
}

/** DELETE = remove from watchlist (also idempotent — 404-less). */
export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'watchlist:remove',
    identifier: clientIdFromRequest(req, user.id),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  // DELETE bodies are technically allowed; we accept them but also a query param.
  const url = new URL(req.url);
  let traderSlug = url.searchParams.get('traderSlug') ?? '';
  if (!traderSlug) {
    try {
      const raw = (await req.json()) as unknown;
      const parsed = Body.safeParse(raw);
      if (parsed.success) traderSlug = parsed.data.traderSlug;
    } catch {
      /* empty body is fine if the query param was provided */
    }
  }
  // Validate the same way the POST body schema would — caps length + matches the
  // slug regex enforced by trader onboarding. Defends against unbounded
  // query-string input feeding a DB query.
  const slugCheck = Body.safeParse({ traderSlug });
  if (!slugCheck.success) {
    return NextResponse.json(
      { ok: false, error: 'Invalid or missing traderSlug.' },
      { status: 400 },
    );
  }
  traderSlug = slugCheck.data.traderSlug;

  const { investor, trader } = await loadContext(user.id, traderSlug);
  if (!investor || !trader) {
    return NextResponse.json({ ok: true, watching: false });
  }

  try {
    await prisma.watchlistItem.deleteMany({
      where: { investorId: investor.id, traderId: trader.id },
    });
    return NextResponse.json({ ok: true, watching: false });
  } catch (err) {
    console.error('watchlist remove failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not remove from watchlist.' },
      { status: 500 },
    );
  }
}
