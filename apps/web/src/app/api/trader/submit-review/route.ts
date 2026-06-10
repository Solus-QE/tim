/**
 * Trader submits their profile for admin verification.
 *
 * Onboarding deliberately creates profiles in `draft` (paper-first: no
 * broker import at signup). The admin PENDING queue only lists
 * `pending_verification`, so without this transition a draft trader could
 * never be reviewed. The trader decides when they're ready; the admin
 * decides the outcome. `rejected` traders may resubmit after addressing
 * feedback - the admin re-decides.
 */

import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const RL = { limit: 10, windowMs: 60_000 } as const;

const SUBMITTABLE = new Set(['draft', 'rejected']);

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'trader:submit-review',
    identifier: clientIdFromRequest(req, user.id),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  // No request body: the action targets the caller's own profile only.
  const trader = await prisma.traderProfile.findUnique({ where: { userId: user.id } });
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'No trader profile.' }, { status: 404 });
  }
  if (!SUBMITTABLE.has(trader.status)) {
    return NextResponse.json(
      { ok: false, error: `Profile is ${trader.status}; only draft or rejected profiles can be submitted.` },
      { status: 409 },
    );
  }

  try {
    await prisma.traderProfile.update({
      where: { id: trader.id },
      data: { status: 'pending_verification' },
    });
    return NextResponse.json({ ok: true, status: 'pending_verification' });
  } catch (err) {
    console.error('submit-review failed', err);
    return NextResponse.json({ ok: false, error: 'Could not submit for review.' }, { status: 500 });
  }
}
