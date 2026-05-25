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

/** Throw a redirect if there's no signed-in user. Use in protected pages. */
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) {
    const { redirect } = await import('next/navigation');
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
 *  the natural key. */
export async function upsertUser(email: string, role: UserRole): Promise<User> {
  const normalized = email.trim().toLowerCase();
  // The clerkId column is `@unique`; for non-Clerk sessions we use a stable
  // synthetic ID derived from the email so we can swap to Clerk later without
  // breaking referential integrity.
  const syntheticClerkId = `email:${normalized}`;
  return prisma.user.upsert({
    where: { email: normalized },
    create: {
      email: normalized,
      clerkId: syntheticClerkId,
      role,
    },
    update: {
      // Don't downgrade role on subsequent sign-ins. If they're admin already
      // they stay admin.
      role: role === 'admin' ? 'admin' : undefined,
    },
  });
}
