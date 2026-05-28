/**
 * IBKR preview — fetch executions for the requesting user's IBKR account
 * (mock or sandbox, decided by the engine) and return them to the browser
 * for review before they're submitted to /api/trader/onboard.
 *
 * The engine handles the actual IBKR call and holds the shared secret.
 * This route exists so the secret never reaches the browser.
 *
 * Session-gated: only logged-in users can preview an IBKR import.
 */
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { importFromIBKR } from '@/lib/engine';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({
  // IBKR account ids are alphanumeric (e.g. DU1234567, U1234567). Constrain
  // the alphabet so a logged-in caller cannot pass smuggling chars (NUL,
  // CR/LF, JSON separators) into anything we forward to the engine or log.
  accountId: z
    .string()
    .max(64)
    .regex(/^[A-Za-z0-9_-]*$/, 'Account ids must be alphanumeric')
    .optional(),
  days: z.number().int().min(1).max(365 * 2).optional(),
  // Allowing a backend override here would let any logged-in user force the
  // sandbox backend, which could spam our IBKR rate limit. Don't expose it.
});

// IBKR sandbox connections are expensive (TCP to TWS/Gateway, ~seconds).
// Cap aggressively even though the route already gates on session: a logged-in
// abuser could otherwise hammer the IBKR socket from a script.
const RL = { limit: 10, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'ibkr:preview',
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
    const result = await importFromIBKR({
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
    console.error('ibkr-preview failed', err);
    const message = err instanceof Error ? err.message : 'IBKR import failed.';
    // The engine returns 503 when the requested backend isn't available
    // (e.g. ib_async not installed for sandbox). Pass through a useful hint.
    const status = /503|backend|ib_async/i.test(message) ? 503 : 502;
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
