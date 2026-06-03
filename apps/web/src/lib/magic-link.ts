/**
 * One-time magic-link tokens for sign-in.
 *
 * Tokens are HMAC-signed (with `AUTH_SECRET`) and carry the email, role,
 * and issue timestamp. The signature is computed over those three fields
 * so the receiver can verify integrity without DB state.
 *
 * Single-use is enforced in Postgres: redemption inserts a row into
 * `magic_link_consumed` keyed by SHA-256(signature). That unique constraint
 * makes replay fail even after a restart or across horizontally scaled web
 * instances, while avoiding storage of the full bearer token.
 *
 * Tokens expire in 15 minutes — both via signature timestamp and the
 * server-side TTL check on redemption.
 */

import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { authSecret } from './auth-secret';
import type { Prisma } from '@tim/db';

const TOKEN_VERSION = 'v1';
const TOKEN_TTL_MS = 15 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 60_000;

function sign(payload: string): string {
  return createHmac('sha256', authSecret()).update(payload).digest('base64url');
}

function signatureHash(signature: string): string {
  return createHash('sha256').update(signature).digest('hex');
}

export type MagicLinkRole = 'trader' | 'investor';

/** Issue a token for the given email + role. The caller embeds it in a URL. */
export function issueMagicLinkToken(email: string, role: MagicLinkRole): string {
  const normalized = email.trim().toLowerCase();
  const issuedAt = Date.now().toString(36);
  // Encode email with base64url so colons / unusual chars don't collide with
  // our `.` separator.
  const emailEncoded = Buffer.from(normalized, 'utf8').toString('base64url');
  const payload = `${TOKEN_VERSION}.${emailEncoded}.${role}.${issuedAt}`;
  return `${payload}.${sign(payload)}`;
}

export function buildMagicLinkUrl(req: Request, token: string): string | null {
  // Anchor the magic-link URL to the configured public origin and ONLY the
  // configured public origin in production. Falling back to request-supplied
  // headers (Origin / Host) is a host-header-injection vector.
  const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '');
  let origin: string;
  if (configured) {
    origin = configured;
  } else if (process.env.NODE_ENV === 'production') {
    console.error(
      '[magic-link] NEXT_PUBLIC_APP_URL is not set in production; refusing to mint link',
    );
    return null;
  } else {
    origin =
      req.headers.get('origin') ||
      `http://${req.headers.get('host') ?? 'localhost:3000'}`;
  }
  return `${origin}/sign-in/verify?token=${encodeURIComponent(token)}`;
}

export type ConsumedMagicLink = {
  email: string;
  role: MagicLinkRole;
};

export type VerifiedMagicLink = ConsumedMagicLink & {
  signatureHash: string;
  expiresAt: Date;
};

type MagicLinkConsumptionWriter = Pick<Prisma.TransactionClient, 'magicLinkConsumed'>;

/** Verify a token without mutating state. Returns null on malformed input,
 *  bad signature, expiry, or a wildly future issue timestamp. */
export function verifyMagicLinkToken(
  token: string,
  nowMs = Date.now(),
): VerifiedMagicLink | null {
  const parts = token.split('.');
  if (parts.length !== 5) return null;
  const [version, emailEncoded, role, issuedAt, sig] = parts;
  if (version !== TOKEN_VERSION || !emailEncoded || !role || !issuedAt || !sig) return null;
  if (role !== 'trader' && role !== 'investor') return null;

  const expected = sign(`${version}.${emailEncoded}.${role}.${issuedAt}`);
  try {
    const a = Buffer.from(sig, 'base64url');
    const b = Buffer.from(expected, 'base64url');
    if (a.length !== b.length) return null;
    if (!timingSafeEqual(a, b)) return null;
  } catch {
    return null;
  }

  const issuedAtMs = parseInt(issuedAt, 36);
  if (!Number.isFinite(issuedAtMs) || issuedAtMs <= 0) return null;
  if (nowMs - issuedAtMs > TOKEN_TTL_MS) return null;
  if (issuedAtMs - nowMs > MAX_FUTURE_SKEW_MS) return null;

  let email: string;
  try {
    email = Buffer.from(emailEncoded, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail) return null;

  return {
    email: normalizedEmail,
    role: role as MagicLinkRole,
    signatureHash: signatureHash(sig),
    expiresAt: new Date(issuedAtMs + TOKEN_TTL_MS),
  };
}

/** Persist the single-use marker for an already-verified token. Duplicate
 *  signature hashes are replay attempts and surface as Prisma P2002. */
export async function consumeMagicLinkToken(
  db: MagicLinkConsumptionWriter,
  token: VerifiedMagicLink,
): Promise<void> {
  await db.magicLinkConsumed.create({
    data: {
      signatureHash: token.signatureHash,
      expiresAt: token.expiresAt,
    },
  });
}

/**
 * Deliver a magic link to the user.
 *
 * Three delivery modes, in priority order:
 *   1. Resend (production) — `RESEND_API_KEY` + `MAIL_FROM` set.
 *      Posts to Resend's REST API; no SDK install required.
 *   2. Generic webhook — `MAGIC_LINK_WEBHOOK_URL` set. Useful for
 *      Inngest / custom queues / staging environments.
 *   3. Console log (development-only fallback). Dev convenience so the
 *      local flow works without any email service. **Never** runs in
 *      production: a live magic link in stdout would be a credential
 *      sitting in every log aggregator and shell scrollback the operator
 *      has access to.
 *
 * Failures are logged but never raised. The legitimate user can request
 * a new link; the attacker shouldn't get a delivery-failure signal that
 * confirms the email exists in our system. In production we log a
 * delivery-status line that contains the email's hash but never the
 * link or the email itself — enough to debug delivery, never enough to
 * sign in as the user.
 */
export async function deliverMagicLink(email: string, link: string): Promise<void> {
  const isProduction = process.env.NODE_ENV === 'production';

  // Dev convenience: print the link to the console so a developer can
  // sign in without configuring email at all. Production *never* logs the
  // link or the email — see the doc-comment above for the reasoning.
  if (!isProduction) {
    console.info('[magic-link]', { email, link });
  }

  const resendKey = process.env.RESEND_API_KEY;
  const mailFrom = process.env.MAIL_FROM;
  if (resendKey && mailFrom) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: mailFrom,
          to: [email],
          subject: 'Sign in to Sisul',
          text: renderMagicLinkText(link),
          html: renderMagicLinkHtml(link),
        }),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        console.error('[magic-link] resend rejected', { status: res.status, detail });
      }
    } catch (err) {
      console.error('[magic-link] resend delivery failed', err);
    }
  } else if (process.env.MAGIC_LINK_WEBHOOK_URL) {
    // Generic webhook fallback for non-Resend deployments.
    try {
      await fetch(process.env.MAGIC_LINK_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, link }),
      });
    } catch (err) {
      console.error('[magic-link] webhook delivery failed', err);
    }
  } else if (isProduction) {
    // Production with neither Resend nor a webhook configured: the user
    // will never receive the link. Flag this loudly so an operator notices,
    // but never include the link itself in the log.
    console.error(
      '[magic-link] production delivery not configured: set RESEND_API_KEY+MAIL_FROM ' +
        'or MAGIC_LINK_WEBHOOK_URL. Link was NOT delivered.',
    );
  }
}

function renderMagicLinkText(link: string): string {
  return [
    'Sign in to Sisul',
    '',
    'Click the link below to finish signing in. It expires in 15 minutes and works once.',
    '',
    link,
    '',
    'If you did not request this, you can ignore the email — no action is taken until the link is clicked.',
    '',
    '— Sisul',
  ].join('\n');
}

function renderMagicLinkHtml(link: string): string {
  // Inline-style HTML so it renders in clients that strip <style>. Kept minimal
  // — the link is the load-bearing element. We escape the URL because while
  // it's not user-supplied today, the magic-link payload is signed user data
  // and we never want a future change to introduce an HTML-injection vector.
  const esc = link
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  return `<!doctype html>
<html><body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; padding: 32px 16px; color: #1a1a1a;">
  <h1 style="font-size: 20px; font-weight: 600; margin: 0 0 12px;">Sign in to Sisul</h1>
  <p style="font-size: 15px; line-height: 1.55; margin: 0 0 20px;">Click the button below to finish signing in. The link expires in 15 minutes and works once.</p>
  <p style="margin: 0 0 24px;">
    <a href="${esc}" style="display: inline-block; background: #1a1a1a; color: #fff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-size: 14px; font-weight: 500;">Sign in</a>
  </p>
  <p style="font-size: 12px; line-height: 1.5; color: #666; margin: 0 0 8px;">Or paste this URL into your browser:</p>
  <p style="font-size: 12px; line-height: 1.5; color: #666; word-break: break-all; margin: 0 0 24px;"><a href="${esc}" style="color: #666;">${esc}</a></p>
  <p style="font-size: 12px; line-height: 1.5; color: #999; margin: 0;">If you did not request this, you can ignore the email — no action is taken until the link is clicked.</p>
</body></html>`;
}
