/**
 * Admin decision on an investor's accredited verification.
 *
 * Mirrors the trader-approval route at /api/admin/trader/[id]/[decision].
 * The investor's `accreditedStatus` enum has more states than the trader
 * status, but the admin decision flow only moves a `pending` investor to
 * either `verified` or `rejected` — same UX shape as traders.
 *
 * Authorization, CSRF, and rate-limiting follow the same pattern as the
 * trader route so a regression on one is hard to apply without breaking
 * the other.
 */

import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { isLikelyCuid } from '@/lib/route-guards';

const VALID_DECISIONS = new Set(['approve', 'reject']);

const RL = { limit: 60, windowMs: 60_000 } as const;

export async function POST(
  req: Request,
  ctx: { params: Promise<{ id: string; decision: string }> },
) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const session = await requireAdmin();

  const rl = rateLimit({
    bucket: 'admin:investor:decision',
    identifier: clientIdFromRequest(req, session.user.id),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  const { id, decision } = await ctx.params;

  if (!VALID_DECISIONS.has(decision)) {
    return NextResponse.json({ ok: false, error: 'Invalid decision.' }, { status: 400 });
  }
  if (!isLikelyCuid(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid investor id.' }, { status: 400 });
  }

  const investor = await prisma.investorProfile.findUnique({
    where: { id },
    include: { user: { select: { email: true } } },
  });
  if (!investor) {
    return NextResponse.json({ ok: false, error: 'Investor not found.' }, { status: 404 });
  }

  // approve → 'verified' + stamp `accreditedVerifiedAt` and a ~90 day
  // expiry. reject → 'rejected'. We don't downgrade a previously-rejected
  // investor; the admin can flip them back to `verified` if they prove it.
  const now = new Date();
  const ninetyDays = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);
  const updateData =
    decision === 'approve'
      ? {
          accreditedStatus: 'verified' as const,
          accreditedVerifiedAt: now,
          accreditedExpiresAt: ninetyDays,
        }
      : { accreditedStatus: 'rejected' as const };
  const newStatus = decision === 'approve' ? 'verified' : 'rejected';

  try {
    // Atomic: status update + audit row. Same guarantee the trader path
    // gives — the audit log can never disagree with the actual status flip.
    await prisma.$transaction([
      prisma.investorProfile.update({
        where: { id },
        data: updateData,
      }),
      prisma.adminAudit.create({
        data: {
          adminUserId: session.user.id,
          adminEmail: session.user.email,
          action: `investor.${decision}`,
          targetId: id,
          details: {
            investorEmail: investor.user.email,
            investorDisplayName: investor.displayName,
            priorStatus: investor.accreditedStatus,
            newStatus,
          },
        },
      }),
    ]);
    console.info('admin_investor_decision', {
      adminUserId: session.user.id,
      adminEmail: session.user.email,
      investorId: id,
      investorEmail: investor.user.email,
      priorStatus: investor.accreditedStatus,
      newStatus,
      at: now.toISOString(),
    });
    return NextResponse.json({ ok: true, decision });
  } catch (err) {
    console.error('admin investor decision failed', err);
    return NextResponse.json({ ok: false, error: 'Update failed.' }, { status: 500 });
  }
}
