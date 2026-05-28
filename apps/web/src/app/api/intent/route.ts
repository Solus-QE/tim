import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({
  traderSlug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Invalid trader slug'),
  // Whole dollars only — the Prisma column is Decimal(20,2) so fractional
  // input would silently truncate. The UI sends in 5K steps; this stops
  // direct-API callers from supplying 50000.7777.
  amountUsd: z.number().int().min(10_000).max(100_000_000),
  // Strip ASCII control characters before storing. The notes get appended
  // into the LOI signature marker breadcrumb (`appendSignatureMarker` in
  // intent/loi/route.ts), and control bytes there could either smuggle
  // a forged "[LOI-SIGNED]" line or pollute terminal/log output the next
  // time an operator greps the column. React text rendering is already
  // safe from XSS; this is defense in depth on the storage path.
  notes: z
    .string()
    .max(2000)
    .transform((v) => v.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ''))
    .optional(),
});

const RL = { limit: 30, windowMs: 60_000 } as const;

/**
 * Create or update an investor's allocation intent for a trader.
 *
 * Idempotent per (investor, trader). If the investor previously expressed
 * interest, we update the amount/notes. Status moves to 'interest' (never
 * downgrades a 'loi_signed' back to 'interest' from this endpoint).
 *
 * NOTE: this is non-binding. Pre-license, nothing about this triggers a
 * real allocation. The user-facing copy says so; the regulatory page repeats it.
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'intent:upsert',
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
  const { traderSlug, amountUsd, notes } = parsed.data;

  // Require an investor profile. If they don't have one, surface a clear next step.
  const investor = await prisma.investorProfile.findUnique({ where: { userId: user.id } });
  if (!investor) {
    return NextResponse.json(
      {
        ok: false,
        error: 'You need an investor profile first.',
        redirect: '/dashboard/investor/onboarding',
      },
      { status: 409 },
    );
  }
  if (investor.accreditedStatus === 'unverified') {
    return NextResponse.json(
      {
        ok: false,
        error: 'Confirm your accredited investor status on your profile first.',
        redirect: '/dashboard/investor/onboarding',
      },
      { status: 409 },
    );
  }

  const trader = await prisma.traderProfile.findUnique({ where: { publicSlug: traderSlug } });
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'Trader not found.' }, { status: 404 });
  }

  try {
    const existing = await prisma.allocationIntent.findUnique({
      where: { investorId_traderId: { investorId: investor.id, traderId: trader.id } },
    });
    if (existing && (existing.status === 'loi_signed' || existing.status === 'active')) {
      // Don't downgrade. Update amount/notes only.
      await prisma.allocationIntent.update({
        where: { id: existing.id },
        data: { amountUsd, notes: notes ?? null },
      });
    } else {
      await prisma.allocationIntent.upsert({
        where: { investorId_traderId: { investorId: investor.id, traderId: trader.id } },
        create: {
          investorId: investor.id,
          traderId: trader.id,
          amountUsd,
          notes: notes ?? null,
          status: 'interest',
        },
        update: {
          amountUsd,
          notes: notes ?? null,
          status: 'interest',
        },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('intent upsert failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not save your interest.' },
      { status: 500 },
    );
  }
}
