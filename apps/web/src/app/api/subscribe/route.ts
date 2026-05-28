import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const Body = z.object({
  // Trim + lowercase before validation so we never write two rows that differ
  // only in surrounding whitespace, and so the unique-index does its job.
  email: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.string().email().max(254)),
  persona: z.enum(['trader', 'investor', 'both']),
  // Constrain source to a small safe alphabet so a malicious caller can't
  // smuggle CSV-formula characters into the admin CSV export. The
  // export route also defangs them, but defending at both ends is cheap.
  source: z
    .string()
    .max(64)
    .regex(/^[a-zA-Z0-9._\-: ]*$/, 'source contains disallowed characters')
    .optional(),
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
  // (zod already normalized the email to trimmed-lowercase.)
  try {
    await prisma.emailSubscription.upsert({
      where: { email },
      create: {
        email,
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
