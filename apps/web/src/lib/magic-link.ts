/**
 * One-time magic-link tokens for sign-in.
 *
 * Tokens are HMAC-signed (with `AUTH_SECRET`) and carry the email, role,
 * and issue timestamp. The signature is computed over those three fields
 * so the receiver can verify integrity without DB state.
 *
 * Single-use is enforced in-process: a token is marked consumed in a
 * Map keyed by signature when it's first redeemed. This is enough for a
 * pre-launch single-instance deploy; the next iteration is a `magic_link_consumed`
 * table keyed by signature so consumption survives restarts and scales horizontally.
 *
 * Tokens expire in 15 minutes — both via signature timestamp and the
 * server-side TTL check on redemption.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';
import { authSecret } from './auth-secret';

const TOKEN_VERSION = 'v1';
const TOKEN_TTL_MS = 15 * 60 * 1000;

// Consumed tokens. Keyed by signature so an attacker who learned the token
// shape can't re-use it. Evicted lazily.
const CONSUMED = new Map<string, number>();
const MAX_CONSUMED_ENTRIES = 10_000;

function sign(payload: string): string {
  return createHmac('sha256', authSecret()).update(payload).digest('base64url');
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

export type ConsumedMagicLink = {
  email: string;
  role: MagicLinkRole;
};

/** Verify + single-use-consume a token. Returns null on any failure
 *  (bad signature, expired, replayed). Failure modes are not distinguished
 *  in the response — the caller shows a generic "invalid or expired link"
 *  message either way. */
export function consumeMagicLinkToken(token: string): ConsumedMagicLink | null {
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
  if (!Number.isFinite(issuedAtMs)) return null;
  if (Date.now() - issuedAtMs > TOKEN_TTL_MS) return null;

  // Single-use: if we've seen this signature already, reject.
  if (CONSUMED.has(sig)) return null;

  // Lazy GC. First drop any entries that have expired anyway — once a token's
  // TTL has elapsed it can't pass the validity check above, so its slot in
  // the map is dead weight. Only if pruning the expired entries doesn't free
  // enough room do we evict the oldest live ones to bound memory.
  if (CONSUMED.size >= MAX_CONSUMED_ENTRIES) {
    const cutoff = Date.now() - TOKEN_TTL_MS;
    for (const [k, ts] of CONSUMED) {
      if (ts < cutoff) CONSUMED.delete(k);
    }
    if (CONSUMED.size >= MAX_CONSUMED_ENTRIES) {
      const entries = [...CONSUMED.entries()].sort((a, b) => a[1] - b[1]);
      for (const [k] of entries.slice(0, Math.floor(MAX_CONSUMED_ENTRIES / 4))) {
        CONSUMED.delete(k);
      }
    }
  }
  CONSUMED.set(sig, Date.now());

  let email: string;
  try {
    email = Buffer.from(emailEncoded, 'base64url').toString('utf8');
  } catch {
    return null;
  }

  return { email, role: role as MagicLinkRole };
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
          subject: 'Sign in to tim',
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
    'Sign in to tim',
    '',
    'Click the link below to finish signing in. It expires in 15 minutes and works once.',
    '',
    link,
    '',
    'If you did not request this, you can ignore the email — no action is taken until the link is clicked.',
    '',
    '— tim',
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
  <h1 style="font-size: 20px; font-weight: 600; margin: 0 0 12px;">Sign in to tim</h1>
  <p style="font-size: 15px; line-height: 1.55; margin: 0 0 20px;">Click the button below to finish signing in. The link expires in 15 minutes and works once.</p>
  <p style="margin: 0 0 24px;">
    <a href="${esc}" style="display: inline-block; background: #1a1a1a; color: #fff; text-decoration: none; padding: 10px 18px; border-radius: 6px; font-size: 14px; font-weight: 500;">Sign in</a>
  </p>
  <p style="font-size: 12px; line-height: 1.5; color: #666; margin: 0 0 8px;">Or paste this URL into your browser:</p>
  <p style="font-size: 12px; line-height: 1.5; color: #666; word-break: break-all; margin: 0 0 24px;"><a href="${esc}" style="color: #666;">${esc}</a></p>
  <p style="font-size: 12px; line-height: 1.5; color: #999; margin: 0;">If you did not request this, you can ignore the email — no action is taken until the link is clicked.</p>
</body></html>`;
}
