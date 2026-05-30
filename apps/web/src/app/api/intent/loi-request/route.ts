import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { isLikelyCuid } from '@/lib/route-guards';

/**
 * POST /api/intent/loi-request
 *
 * Nudges an allocation intent from `interest` to `loi_requested` once a Letter
 * of Intent row already exists for it. This used to happen as a side effect of
 * rendering GET /loi/[id] — a state-changing write inside a page render, which
 * gets none of the request guards and could be triggered by a prefetch, an
 * <img>, or a forced navigation. It now lives behind this explicit,
 * same-origin + rate-limited + session-guarded POST, invoked by the LOI page
 * only when the investor actually lands on their own Letter.
 *
 * Ownership is enforced the same way the sign route (PATCH /api/intent/loi)
 * does it: resolve the intent through the LOI, and refuse if the intent's
 * investor isn't the session user. Idempotent — a no-op once the intent has
 * already moved past `interest`.
 *
 * Like the sibling intent routes, this writes no admin_audit row: it's a
 * routine investor self-service transition, not an admin action.
 */

const Body = z.object({
  // The page knows the LOI id (its URL is /loi/[id]); resolving the intent
  // through the LOI gives us the same ownership chain the sign route uses.
  loiId: z
    .string()
    .refine(isLikelyCuid, 'Invalid Letter of Intent id'),
});

const RL = { limit: 15, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'loi:request-transition',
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
  const { loiId } = parsed.data;

  const loi = await prisma.letterOfIntent.findUnique({
    where: { id: loiId },
    include: { allocationIntent: { include: { investor: true } } },
  });
  if (!loi) {
    return NextResponse.json({ ok: false, error: 'Letter of Intent not found.' }, { status: 404 });
  }
  // Ownership: the intent's investor must be the session user. 403 on a
  // mismatch (the page itself 404s a non-owner, but an API call is explicit).
  if (loi.allocationIntent.investor.userId !== user.id) {
    return NextResponse.json({ ok: false, error: 'Not your Letter of Intent.' }, { status: 403 });
  }

  const intent = loi.allocationIntent;
  // Only ever move forward, and only from `interest`. Never downgrade a signed
  // or otherwise-advanced intent. Already past `interest` → idempotent no-op.
  if (intent.status !== 'interest') {
    return NextResponse.json({ ok: true, status: intent.status, changed: false });
  }

  try {
    await prisma.allocationIntent.update({
      where: { id: intent.id },
      data: { status: 'loi_requested' },
    });
    return NextResponse.json({ ok: true, status: 'loi_requested', changed: true });
  } catch (err) {
    console.error('loi-request transition failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not update the Letter of Intent status.' },
      { status: 500 },
    );
  }
}
