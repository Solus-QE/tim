import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({
  email: z.string().email().max(254),
  persona: z.enum(['trader', 'investor', 'both']),
  source: z.string().max(64).optional(),
});

// 5 subscribes / minute / IP — much more than a real signer needs.
const RL = { limit: 5, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const rl = rateLimit({
    bucket: 'subscribe',
    identifier: clientIdFromRequest(req),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = Body.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 },
    );
  }
  const { email, persona, source } = parsed.data;

  // Upsert: if they're already subscribed, update their persona/source so
  // the latest declared interest wins. We do not error on duplicates.
  try {
    await prisma.emailSubscription.upsert({
      where: { email: email.toLowerCase() },
      create: {
        email: email.toLowerCase(),
        persona,
        source: source ?? null,
      },
      update: {
        persona,
        source: source ?? null,
      },
    });
  } catch (err) {
    console.error('subscribe failed', err);
    return NextResponse.json({ ok: false, error: 'Could not save subscription' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
