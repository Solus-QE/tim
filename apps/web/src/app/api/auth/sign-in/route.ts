import { NextResponse } from 'next/server';
import { z } from 'zod';
import { setSessionCookie, upsertUser } from '@/lib/auth';

const Body = z.object({
  email: z.string().email().max(254),
  role: z.enum(['trader', 'investor']),
});

/**
 * Dev/pre-launch sign-in: email + role.
 *
 * Production should:
 *   - Send a magic-link via email (Resend or Postmark)
 *   - OR delegate to Clerk / NextAuth
 *
 * Today we just trust the email. That's acceptable for the waitlist and
 * non-binding LOI surface but MUST harden before this auth has access to
 * any money-moving capability.
 */
export async function POST(req: Request) {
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
  const { email, role } = parsed.data;

  try {
    const user = await upsertUser(email, role);
    await setSessionCookie(user.id);
    return NextResponse.json({ ok: true, redirect: '/dashboard' });
  } catch (err) {
    console.error('sign-in failed', err);
    return NextResponse.json({ ok: false, error: 'Could not sign in' }, { status: 500 });
  }
}
