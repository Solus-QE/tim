/**
 * Lightweight session auth for tim.
 *
 * Goals:
 * - Real session semantics: HTTP-only signed cookies, server-side session
 *   records, and immediate logout revocation.
 * - No external service dependency (Clerk, Auth0) — pre-license we just need
 *   to know who's signed in so we can save their profile + intents.
 * - Clean abstraction: every page asks for `getSession()`, never touches
 *   cookie internals. Swapping to Clerk later is replacing this file only.
 *
 * Password + TOTP flows live in the API routes and helper modules. This file
 * deliberately only owns the cookie/session lookup boundary.
 */

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { prisma } from './db';
import { authSecret } from './auth-secret';
import type { Prisma, User, UserRole } from '@tim/db';

// In production we use the `__Host-` prefix. Browsers enforce extra rules for
// `__Host-`-prefixed cookies: must be `Secure`, must use `Path=/`, and must
// have no `Domain` attribute. That makes them un-overwritable by a sibling
// subdomain or a downgraded-protocol page — closing a class of cookie-fixation
// attacks at the browser layer.
//
// We keep the unprefixed name in dev / preview so http://localhost works
// (the `Secure` requirement on `__Host-` would otherwise drop the cookie).
const COOKIE_NAME =
  process.env.NODE_ENV === 'production' ? '__Host-tim_session' : 'tim_session';
const SESSION_VERSION = 'v3';
// 30 days. The cookie's own maxAge enforces this in the browser; the
// database `expiresAt` enforces it server-side too, so a cookie copied to
// another browser past expiry is still rejected.
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const LAST_SEEN_WRITE_INTERVAL_MS = 5 * 60 * 1000;

// Session ids are Prisma cuids: leading `c` plus 20-30 alphanumerics. We bound
// what we'll even try to look up in Postgres so a forged-but-signed cookie
// containing a giant or malformed id can't drive a wasteful query path. The
// HMAC check already gates the cookie; this is defense in depth.
const SESSION_ID_RE = /^c[a-z0-9]{20,30}$/;
const SESSION_SECRET_RE = /^[A-Za-z0-9_-]{43}$/;

function sign(payload: string): string {
  return createHmac('sha256', authSecret()).update(payload).digest('base64url');
}

function pack(sessionId: string, secret: string): string {
  // payload = version.sessionId.secret. The secret is also stored hashed in
  // Postgres; the HMAC keeps malformed cookies away from the database path.
  const payload = `${SESSION_VERSION}.${sessionId}.${secret}`;
  return `${payload}.${sign(payload)}`;
}

function unpack(value: string): { sessionId: string; secret: string } | null {
  // Bound the input before doing crypto work. A valid cookie is well under
  // 200 bytes; a 1MB cookie is an attacker burning our CPU on HMAC verify.
  if (value.length > 512) return null;
  const parts = value.split('.');
  if (parts.length !== 4) return null;
  const [version, sessionId, secret, sig] = parts;
  if (version !== SESSION_VERSION || !sessionId || !secret || !sig) return null;
  if (!SESSION_ID_RE.test(sessionId)) return null;
  if (!SESSION_SECRET_RE.test(secret)) return null;
  const expected = sign(`${version}.${sessionId}.${secret}`);
  try {
    const a = Buffer.from(sig, 'base64url');
    const b = Buffer.from(expected, 'base64url');
    if (a.length !== b.length) return null;
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }
  return { sessionId, secret };
}

function hashSessionSecret(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

function safeEqualHex(aHex: string, bHex: string): boolean {
  try {
    const a = Buffer.from(aHex, 'hex');
    const b = Buffer.from(bHex, 'hex');
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export type Session = {
  user: User;
  sessionId: string;
};

type UserWriter = Pick<Prisma.TransactionClient, 'user'>;
type SessionWriter = Pick<Prisma.TransactionClient, 'userSession'>;

export type SessionCookieMetadata = {
  userAgent?: string | null;
  ipHash?: string | null;
};

/** Read the current signed-in user from the request cookies. */
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const cookie = store.get(COOKIE_NAME);
  if (!cookie?.value) return null;
  const parsed = unpack(cookie.value);
  if (!parsed) return null;

  const row = await prisma.userSession.findUnique({
    where: { id: parsed.sessionId },
    include: { user: true },
  });
  if (!row || row.revokedAt) return null;
  if (row.expiresAt.getTime() <= Date.now()) return null;
  if (!safeEqualHex(row.sessionSecretHash, hashSessionSecret(parsed.secret))) {
    return null;
  }

  if (Date.now() - row.lastSeenAt.getTime() > LAST_SEEN_WRITE_INTERVAL_MS) {
    await prisma.userSession
      .update({
        where: { id: row.id },
        data: { lastSeenAt: new Date() },
      })
      .catch(() => undefined);
  }

  return { user: row.user, sessionId: row.id };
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
export async function setSessionCookie(
  userId: string,
  metadata: SessionCookieMetadata = {},
  db: SessionWriter = prisma,
): Promise<void> {
  const secret = randomBytes(32).toString('base64url');
  const session = await db.userSession.create({
    data: {
      userId,
      sessionSecretHash: hashSessionSecret(secret),
      userAgent: metadata.userAgent?.slice(0, 255) || null,
      ipHash: metadata.ipHash || null,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    },
  });
  const store = await cookies();
  store.set(COOKIE_NAME, pack(session.id, secret), {
    httpOnly: true,
    sameSite: 'lax',
    // `__Host-` prefixed cookies must be Secure; we force this in production.
    // In dev (NODE_ENV !== 'production') the unprefixed name is used and
    // Secure is left off so http://localhost still receives the cookie.
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  const cookie = store.get(COOKIE_NAME);
  const parsed = cookie?.value ? unpack(cookie.value) : null;
  if (parsed) {
    await prisma.userSession
      .updateMany({
        where: { id: parsed.sessionId, revokedAt: null },
        data: { revokedAt: new Date() },
      })
      .catch(() => undefined);
  }
  // Match the attributes we used at set-time so the browser actually
  // overwrites the existing cookie rather than dropping a sibling with
  // different attributes. `Path=/` and the `__Host-` semantics MUST line up.
  store.set(COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  });
}

/** Find-or-create a user by email + initial role. Idempotent; the email is
 *  the natural key. If ADMIN_EMAIL matches, the user is promoted to admin
 *  regardless of the role they claimed in the sign-in form. */
export async function upsertUser(email: string, role: UserRole): Promise<User> {
  return upsertUserWithClient(prisma, email, role);
}

export async function upsertUserWithClient(
  db: UserWriter,
  email: string,
  role: UserRole,
  options: { emailVerifiedAt?: Date } = {},
): Promise<User> {
  const normalized = email.trim().toLowerCase();
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const effectiveRole: UserRole = adminEmail && normalized === adminEmail ? 'admin' : role;

  const syntheticClerkId = `email:${normalized}`;
  return db.user.upsert({
    where: { email: normalized },
    create: {
      email: normalized,
      clerkId: syntheticClerkId,
      role: effectiveRole,
      emailVerifiedAt: options.emailVerifiedAt,
    },
    update: {
      // Bake in admin if the email matches; otherwise leave role alone (don't
      // downgrade a previously-promoted admin).
      role: effectiveRole === 'admin' ? 'admin' : undefined,
      emailVerifiedAt: options.emailVerifiedAt,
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
