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
    bucket: 'admin:decision',
    identifier: clientIdFromRequest(req, session.user.id),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  const { id, decision } = await ctx.params;

  if (!VALID_DECISIONS.has(decision)) {
    return NextResponse.json({ ok: false, error: 'Invalid decision.' }, { status: 400 });
  }
  if (!isLikelyCuid(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid trader id.' }, { status: 400 });
  }

  const trader = await prisma.traderProfile.findUnique({ where: { id } });
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'Trader not found.' }, { status: 404 });
  }

  const newStatus = decision === 'approve' ? 'verified' : 'rejected';

  try {
    // Atomically: flip the trader status, write the audit row. If either
    // half fails, neither commits — the audit log can never be out of sync
    // with the actual status change.
    await prisma.$transaction([
      prisma.traderProfile.update({
        where: { id },
        data: { status: newStatus },
      }),
      prisma.adminAudit.create({
        data: {
          adminUserId: session.user.id,
          adminEmail: session.user.email,
          action: `trader.${decision}`,
          targetId: id,
          details: {
            traderSlug: trader.publicSlug,
            priorStatus: trader.status,
            newStatus,
          },
        },
      }),
    ]);
    // Keep the console line too — Axiom / Sentry pick it up immediately,
    // while the DB row is the durable record we'd hand a regulator.
    console.info('admin_decision', {
      adminUserId: session.user.id,
      adminEmail: session.user.email,
      traderId: id,
      traderSlug: trader.publicSlug,
      priorStatus: trader.status,
      newStatus,
      at: new Date().toISOString(),
    });
    return NextResponse.json({ ok: true, decision });
  } catch (err) {
    console.error('admin decision failed', err);
    return NextResponse.json({ ok: false, error: 'Update failed.' }, { status: 500 });
  }
}
