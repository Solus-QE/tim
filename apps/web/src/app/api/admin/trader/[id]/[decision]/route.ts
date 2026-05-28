import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const VALID_DECISIONS = new Set(['approve', 'reject']);
// Prisma cuids are `c` + 24 alphanumerics. Tighten to that shape so a
// malformed id can't reach the DB layer even via an unconstrained route param.
const CUID_RE = /^c[a-z0-9]{20,30}$/;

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
  if (!CUID_RE.test(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid trader id.' }, { status: 400 });
  }

  const trader = await prisma.traderProfile.findUnique({ where: { id } });
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'Trader not found.' }, { status: 404 });
  }

  const newStatus = decision === 'approve' ? 'verified' : 'rejected';

  try {
    await prisma.traderProfile.update({
      where: { id },
      data: { status: newStatus },
    });
    // Structured audit line so production logging (Axiom/Sentry) can index.
    // Pre-license we keep this in the application log; once we have an
    // `admin_audit` table this becomes a row write.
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
