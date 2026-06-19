import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { isLikelyCuid } from '@/lib/route-guards';

const Body = z.object({ orderId: z.string().min(1).max(40) });

const RL = { limit: 60, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();
  const { user } = await requireSession();
  const rl = rateLimit({ bucket: 'paper:cancel', identifier: clientIdFromRequest(req, user.id), ...RL });
  if (!rl.ok) return rateLimitResponse(rl);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success || !isLikelyCuid(parsed.data.orderId)) {
    return NextResponse.json({ ok: false, error: 'Invalid order id' }, { status: 400 });
  }
  const { orderId } = parsed.data;

  // Verify the order exists, belongs to this user's desk, and is still pending.
  const order = await prisma.paperOrder.findUnique({
    where: { id: orderId },
    select: { id: true, status: true, account: { select: { userId: true, kind: true } } },
  });
  if (!order || order.account.userId !== user.id || order.account.kind !== 'trader') {
    return NextResponse.json({ ok: false, error: 'Order not found.' }, { status: 404 });
  }
  if (order.status !== 'pending') {
    return NextResponse.json({ ok: false, error: 'Only pending limit orders can be canceled.' }, { status: 409 });
  }

  // Status-guarded cancel: if the sweep filled it between our read and now, the
  // count is 0 and we report the conflict rather than double-resolving.
  const res = await prisma.paperOrder.updateMany({
    where: { id: orderId, status: 'pending' },
    data: { status: 'canceled', canceledAt: new Date() },
  });
  if (res.count === 0) {
    return NextResponse.json(
      { ok: false, error: 'Order already filled or canceled.' },
      { status: 409 },
    );
  }

  return NextResponse.json({ ok: true, orderId }, { headers: { 'Cache-Control': 'no-store' } });
}
