# Charter 02: Authentication and account security

Area id: `auth`
Depends on: preflight only.

## Purpose

The full account lifecycle: register with email + password, verify via the
dev magic link, sign out, sign back in with the password, request a fresh
magic link, change the password, and exercise the 2FA setup surface. Auth is
custom-built (no Clerk/Auth0), so this charter is the regression net for the
most security-sensitive code in the app.

## Prerequisites

- Creates `beta-auth-1@test.local` with password `BetaTest!auth-2026`.
- No prior state needed.

## Steps

1. Navigate to `/sign-in`; take_snapshot.
   Expect: a three-way mode toggle (Sign in / Create account / Magic link),
   email and password inputs.
2. Switch to "Create account"; fill email `beta-auth-1@test.local`, password
   `BetaTest!auth-2026`, role investor; submit.
   Expect: success copy about checking email, AND a dev-mode verification
   link rendered in the form (the devLink). If no devLink renders, mark this
   and all dependent steps blocked.
3. Click the dev verification link.
   Expect: redirected into `/dashboard` as a signed-in user.
4. Sign out (header menu).
   Expect: returned to a signed-out state; `/dashboard` now redirects to
   sign-in.
5. Sign in with email `beta-auth-1@test.local` and password
   `BetaTest!auth-2026` (Sign in mode).
   Expect: lands on `/dashboard`.
6. Try a WRONG password (`WrongPassword-123456`).
   Expect: a generic error; no hint whether email exists; not signed in.
   (Do this in a fresh attempt after step 5's sign-in by signing out first.)
7. Navigate to `/dashboard/security` (signed in again if step 6 signed you
   out); take_snapshot.
   Expect: password change form, 2FA (authenticator app) section, active
   sessions list.
8. Change the password to `BetaTest!auth-2026b`.
   Expect: success confirmation; copy mentions other sessions are revoked.
9. Sign out, sign back in with the NEW password.
   Expect: works. (Old password should now fail; verify once.)
10. In `/dashboard/security`, start 2FA setup.
    Expect: a QR code and/or a base32 secret displayed, and a code input.
11. Enter a deliberately wrong 6-digit code (`000000`).
    Expect: rejected with an error; 2FA NOT enabled.
12. Full 2FA enable (optional, only if cleanly possible): compute a current
    TOTP code from the displayed secret using a READ-ONLY node eval against
    the repo's own helper, e.g.
    `node --import tsx -e "<import totpCodeForCounter from apps/web/src/lib/totp.ts and print the current code for the secret>"`.
    If that works: enable 2FA, sign out, sign in again and confirm the 2FA
    code is demanded, then DISABLE 2FA before finishing the charter. If the
    eval is awkward or fails, mark this single step `blocked` (that is an
    honest, acceptable outcome) and ensure 2FA is left DISABLED.
13. Request a magic link (Magic link mode) for `beta-auth-1@test.local`.
    Expect: success copy with a 15-minute expiry mention and a devLink;
    clicking the devLink signs in. NOTE: if 2FA ended up enabled and not
    disabled, magic-link sign-in is refused by design — that refusal is a
    PASS, not a bug.
14. Sign out to leave the browser signed out for the next charter.

## Record

- Screenshots after steps 2, 7, 10 (`auth-2.png`, `auth-7.png`,
  `auth-10.png`). NEVER screenshot a page while the 2FA secret is the only
  thing protecting a real account — these are throwaway accounts, fine here.
- Console messages after steps 3 and 9.
- Note exact copy of error messages (they should be generic, not
  user-enumerating).

## Known gotchas

- Registration and sign-in are rate-limited per IP; a 429 after repeated
  attempts is the limiter working. Wait 60s, retry once.
- The devLink only appears when RESEND_API_KEY is unset (true in local dev).
- Magic-link refusal for a 2FA-enabled account is intentional security
  behavior (forces the password+TOTP path).
