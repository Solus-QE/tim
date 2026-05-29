/**
 * DELETE /api/admin/users/[id]
 *
 * Hard-delete a user account. Cascades through Prisma:
 *   - trader_profile → trades, anchors, snapshots, dnas, stress_reports,
 *     allocation_intents (and their LOIs), watchlist_items
 *   - investor_profile → allocation_intents (and their LOIs), watchlist_items
 *
 * The admin_audit table does NOT cascade — adminUserId is intentionally
 * FK-less so the audit trail outlives the actor. The same property applies
 * to the row we write here: the deletion event is logged, and the log
 * survives even if the deleting admin's account is itself deleted later.
 *
 * Safety guards (defense in depth: both UI and API enforce them):
 *   - Refuse to delete the operator's own account.
 *   - Refuse to delete the ADMIN_EMAIL holder.
 *   - Refuse to delete the *last remaining* admin, regardless of email
 *     match — keeps the system recoverable.
 *
 * The destructive nature warrants a confirmation step on the client; the
 * API itself accepts any DELETE that passes the guards. We separate
 * "intent to delete" (UI confirmation) from "authorization to delete"
 * (admin session + CSRF + rate limit) cleanly.
 */

import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import {
  isConfiguredAdminEmail,
  isLikelyCuid,
  isSelfTarget,
  wouldRemoveLastAdmin,
} from '@/lib/route-guards';

// Deliberately tight. A legitimate admin will not delete 30 accounts a
// minute; volume above that is mis-tooling or abuse.
const RL = { limit: 10, windowMs: 60_000 } as const;

export async function DELETE(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const session = await requireAdmin();

  const rl = rateLimit({
    bucket: 'admin:user:delete',
    identifier: clientIdFromRequest(req, session.user.id),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  const { id } = await ctx.params;

  if (!isLikelyCuid(id)) {
    return NextResponse.json({ ok: false, error: 'Invalid user id.' }, { status: 400 });
  }

  // Self-delete guard. Two reasons: (1) avoids the operator locking
  // themselves out mid-action; (2) anyone with admin privileges can still
  // be removed by another admin, which is the right authorization model.
  if (isSelfTarget(id, session.user.id)) {
    return NextResponse.json(
      { ok: false, error: 'You cannot delete your own account.' },
      { status: 400 },
    );
  }

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, role: true },
  });
  if (!target) {
    return NextResponse.json({ ok: false, error: 'User not found.' }, { status: 404 });
  }

  // ADMIN_EMAIL guard. Auto-promotion is wired to this env var; if we let
  // the row vanish, the next sign-in would re-create it as admin anyway,
  // but in the gap an operator could lose privileged access. Treat the
  // configured admin email as the platform's break-glass account.
  if (isConfiguredAdminEmail(target.email, process.env.ADMIN_EMAIL)) {
    return NextResponse.json(
      {
        ok: false,
        error:
          'This is the configured ADMIN_EMAIL account and cannot be deleted from the UI.',
      },
      { status: 400 },
    );
  }

  // Last-admin guard. Even if the operator isn't deleting themselves, they
  // could be about to delete the *only other* admin. Block it.
  if (target.role === 'admin') {
    const adminCount = await prisma.user.count({ where: { role: 'admin' } });
    if (wouldRemoveLastAdmin(target.role, adminCount)) {
      return NextResponse.json(
        { ok: false, error: 'Cannot delete the last admin.' },
        { status: 400 },
      );
    }
  }

  try {
    // Atomic: write the audit row, then delete. We write the audit row
    // BEFORE the delete because the row references `target` data; if the
    // delete failed after the audit write, the audit would still
    // accurately describe an attempted action — which is what audit logs
    // are for. The transaction rolls back both halves on engine errors.
    await prisma.$transaction([
      prisma.adminAudit.create({
        data: {
          adminUserId: session.user.id,
          adminEmail: session.user.email,
          action: 'user.delete',
          targetId: id,
          details: {
            targetEmail: target.email,
            targetRole: target.role,
          },
        },
      }),
      prisma.user.delete({ where: { id } }),
    ]);
    console.info('admin_user_delete', {
      adminUserId: session.user.id,
      adminEmail: session.user.email,
      targetUserId: id,
      targetEmail: target.email,
      targetRole: target.role,
      at: new Date().toISOString(),
    });
    return NextResponse.json(
      { ok: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    console.error('admin user delete failed', err);
    return NextResponse.json(
      { ok: false, error: 'Delete failed.' },
      { status: 500 },
    );
  }
}
