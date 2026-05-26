import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';

const VALID_DECISIONS = new Set(['approve', 'reject']);

export async function POST(
  _req: Request,
  ctx: { params: Promise<{ id: string; decision: string }> },
) {
  await requireAdmin();
  const { id, decision } = await ctx.params;

  if (!VALID_DECISIONS.has(decision)) {
    return NextResponse.json({ ok: false, error: 'Invalid decision.' }, { status: 400 });
  }

  const trader = await prisma.traderProfile.findUnique({ where: { id } });
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'Trader not found.' }, { status: 404 });
  }

  try {
    await prisma.traderProfile.update({
      where: { id },
      data: { status: decision === 'approve' ? 'verified' : 'rejected' },
    });
    return NextResponse.json({ ok: true, decision });
  } catch (err) {
    console.error('admin decision failed', err);
    return NextResponse.json({ ok: false, error: 'Update failed.' }, { status: 500 });
  }
}
