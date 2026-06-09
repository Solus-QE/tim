import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

/**
 * Trader onboarding.
 *
 * This flow now creates an app-owned trader profile and a simulated paper
 * desk. Alpaca verification is not part of onboarding anymore; trader paper
 * orders are handled entirely inside Sisul's paper ledger.
 */

// Slug validator: lowercase alphanumerics + single internal hyphens, no
// leading or trailing hyphen, no `--` run. The Prisma column is unique;
// what we're guarding against here is URL-confusable shapes (`-`, `--`,
// `a---b`) that would look ambiguous on a public profile URL.
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const Body = z.object({
  displayName: z.string().min(2).max(120),
  bio: z.string().max(1000),
  strategyDescription: z.string().max(4000),
  publicSlug: z
    .string()
    .min(3)
    .max(60)
    .regex(SLUG_RE, 'Use lowercase letters, numbers, and single internal hyphens.'),
  performanceFeeShare: z.number().min(0.05).max(0.5),
});

const RL = { limit: 5, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'trader:onboard',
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
  const input = parsed.data;

  // Slug must be unique.
  const slugExists = await prisma.traderProfile.findUnique({
    where: { publicSlug: input.publicSlug },
  });
  if (slugExists) {
    return NextResponse.json(
      { ok: false, error: 'That public slug is already taken. Pick another.' },
      { status: 409 },
    );
  }

  const existingForUser = await prisma.traderProfile.findUnique({ where: { userId: user.id } });
  if (existingForUser) {
    return NextResponse.json(
      { ok: false, error: 'You already have a trader profile.' },
      { status: 409 },
    );
  }

  // Persist atomically.
  try {
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      const trader = await tx.traderProfile.create({
        data: {
          userId: user.id,
          publicSlug: input.publicSlug,
          displayName: input.displayName,
          bio: input.bio,
          strategyDescription: input.strategyDescription,
          performanceFeeShare: input.performanceFeeShare,
          status: 'draft',
          isDemoSeed: false,
        },
      });

      await tx.paperAccount.create({
        data: {
          userId: user.id,
          traderId: trader.id,
          kind: 'trader',
          status: 'active',
        },
      });
    });

    return NextResponse.json({
      ok: true,
      slug: input.publicSlug,
      redirect: '/dashboard/paper',
      status: 'draft',
    });
  } catch (err) {
    console.error('trader onboarding write failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not save trader profile.' },
      { status: 500 },
    );
  }
}
