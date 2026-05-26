/**
 * Lightweight session auth for tim.
 *
 * Goals:
 * - Real session semantics: HTTP-only signed cookies, server-side resolution.
 * - No external service dependency (Clerk, Auth0) — pre-license we just need
 *   to know who's signed in so we can save their profile + intents.
 * - Clean abstraction: every page asks for `getSession()`, never touches
 *   cookie internals. Swapping to Clerk later is replacing this file only.
 *
 * Trade-offs accepted at this stage:
 * - No password. We log users in by their email + persona; identity is
 *   "anyone with this email." For a pre-launch waitlist / signed-LOI flow
 *   that's appropriate; we tighten to real magic-link or OAuth before
 *   anything touches money.
 * - Sessions are HMAC-signed with `AUTH_SECRET` so a malicious client can't
 *   forge them, but we don't yet expire them or maintain a server-side
 *   session table. Both are easy follow-ups.
 */

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { prisma } from './db';
import type { User, UserRole } from '@tim/db';

const COOKIE_NAME = 'tim_session';
const SESSION_VERSION = 'v1';

function authSecret(): Buffer {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    // Dev fallback. Loud about why this is unsafe in prod.
    if (process.env.NODE_ENV === 'production') {
      throw new Error('AUTH_SECRET must be set in production (32+ random bytes hex).');
    }
    return Buffer.from('dev_only_unsafe_secret_change_me_in_production');
  }
  return Buffer.from(s, 'utf8');
}

function sign(payload: string): string {
  return createHmac('sha256', authSecret()).update(payload).digest('base64url');
}

function pack(userId: string): string {
  const payload = `${SESSION_VERSION}.${userId}`;
  return `${payload}.${sign(payload)}`;
}

function unpack(value: string): string | null {
  const parts = value.split('.');
  if (parts.length !== 3) return null;
  const [version, userId, sig] = parts;
  if (version !== SESSION_VERSION || !userId || !sig) return null;
  const expected = sign(`${version}.${userId}`);
  try {
    const a = Buffer.from(sig, 'base64url');
    const b = Buffer.from(expected, 'base64url');
    if (a.length !== b.length) return null;
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  return userId;
}

export type Session = {
  user: User;
};

/** Read the current signed-in user from the request cookies. */
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const cookie = store.get(COOKIE_NAME);
  if (!cookie?.value) return null;
  const userId = unpack(cookie.value);
  if (!userId) return null;
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return null;
  return { user };
}

/** Redirect to sign-in if there's no session. Use in protected pages.
 *  `redirect()` from next/navigation has a `never` return type, so after
 *  the call TS correctly narrows `s` to non-null. */
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) {
    redirect('/sign-in');
  }
  return s;
}

/** Issue a session cookie for a given user. Called from API route handlers. */
export async function setSessionCookie(userId: string): Promise<void> {
  const store = await cookies();
  store.set(COOKIE_NAME, pack(userId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    // 30 days. We don't have a server-side expiry table; this is the only one.
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

/** Find-or-create a user by email + initial role. Idempotent; the email is
 *  the natural key. If ADMIN_EMAIL matches, the user is promoted to admin
 *  regardless of the role they claimed in the sign-in form. */
export async function upsertUser(email: string, role: UserRole): Promise<User> {
  const normalized = email.trim().toLowerCase();
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const effectiveRole: UserRole = adminEmail && normalized === adminEmail ? 'admin' : role;

  const syntheticClerkId = `email:${normalized}`;
  return prisma.user.upsert({
    where: { email: normalized },
    create: {
      email: normalized,
      clerkId: syntheticClerkId,
      role: effectiveRole,
    },
    update: {
      // Bake in admin if the email matches; otherwise leave role alone (don't
      // downgrade a previously-promoted admin).
      role: effectiveRole === 'admin' ? 'admin' : undefined,
    },
  });
}

/** Redirect to sign-in if no session, or 404 if the signed-in user isn't admin.
 *  Use at the top of every /admin page or admin API. */
export async function requireAdmin(): Promise<Session> {
  const session = await requireSession();
  if (session.user.role !== 'admin') {
    // 404 rather than 403 so the page acts as if /admin doesn't exist to
    // non-admins. Cheap obscurity but it's something.
    const { notFound } = await import('next/navigation');
    notFound();
  }
  return session;
}
