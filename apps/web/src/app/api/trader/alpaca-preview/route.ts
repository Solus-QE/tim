/**
 * Alpaca preview — fetch executions for the requesting user's Alpaca account
 * (mock or paper, decided by the engine) and return them to the browser
 * for review before they're submitted to /api/trader/onboard.
 *
 * The engine handles the actual Alpaca call and holds the API credentials.
 * This route exists so those credentials never reach the browser.
 *
 * Session-gated: only logged-in users can preview an Alpaca import.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { importFromAlpaca } from '@/lib/engine';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({
  // Alpaca account ids are alphanumeric Alpaca account numbers / UUIDs.
  // Constrain the alphabet so a logged-in caller cannot pass smuggling chars
  // (NUL, CR/LF, JSON separators) into anything we forward to the engine or log.
  accountId: z
    .string()
    .max(64)
    .regex(/^[A-Za-z0-9_-]*$/, 'Account ids must be alphanumeric')
    .optional(),
  days: z.number().int().min(1).max(365 * 2).optional(),
  // Allowing a backend override here would let any logged-in user force the
  // paper backend, which could spam our Alpaca rate limit. Don't expose it.
});

// Alpaca imports hit a hosted REST API (network round-trip + activities
// pagination). Cap aggressively even though the route already gates on
// session: a logged-in abuser could otherwise hammer the Alpaca API from a
// script.
const RL = { limit: 10, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'alpaca:preview',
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

  try {
    const result = await importFromAlpaca({
      accountId: parsed.data.accountId,
      days: parsed.data.days,
    });
    return NextResponse.json({
      ok: true,
      backend: result.backend,
      accountId: result.account_id,
      tradeCount: result.trade_count,
      trades: result.trades,
    });
  } catch (err) {
    console.error('alpaca-preview failed', err);
    const message = err instanceof Error ? err.message : 'Alpaca import failed.';
    // The engine returns 503 when the requested backend isn't available
    // (e.g. Alpaca credentials missing for the paper backend). Pass through a
    // useful hint.
    const status = /503|backend|credential|ALPACA/i.test(message) ? 503 : 502;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
