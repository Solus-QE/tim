---
name: work-on-auth
description: >-
  Use when touching authentication or sessions — sign-in, registration, the
  session cookie, password hashing, authenticator-app 2FA (TOTP), magic links,
  or AUTH_SECRET. Maps tim's custom auth model (no Clerk/Auth0/NextAuth): which
  file in apps/web/src/lib owns what, the signed-cookie + revocable
  user_sessions design, and the security invariants you must not break
  (constant-time compares, single-use magic links, scrypt params, AES-GCM TOTP
  encryption, fail-fast secret). Pairs with add-api-route for the route guards
  and the pure-function test pattern.
---

# Working on auth & sessions

Auth is **custom and self-hosted** — there is no external provider. Everything
derives from one secret (`AUTH_SECRET`) and lives in focused files under
`apps/web/src/lib/`. The canonical narrative is `docs/architecture.md`
("Auth & sessions") and `docs/security.md`; this skill is the working procedure
and the invariant checklist. `User.clerkId` is **vestigial** (a synthetic
`email:<addr>` value to satisfy a `@unique` constraint) — not a live
integration, don't wire anything new to it.

## Which file owns what

| File | Owns | Edit it when |
|---|---|---|
| `auth-secret.ts` | `authSecret()` — the one signing key | never read `process.env.AUTH_SECRET` elsewhere |
| `auth.ts` | session cookie envelope + `user_sessions` lookup/revoke; `getSession`/`requireSession`/`requireAdmin`/`setSessionCookie`/`clearSessionCookie`/`upsertUser` | session lifecycle, cookie shape, admin gate |
| `password.ts` | scrypt hash/verify + password policy | password rules, rehash, login compare |
| `totp.ts` | base32 secret gen, AES-GCM encrypt/decrypt, code verify, otpauth URL | 2FA setup/verify/disable |
| `magic-link.ts` | HMAC token issue/verify/consume + delivery | magic-link/verification/recovery flows |
| `route-guards.ts` | pure predicates (`directSignInAllowed`, admin guards, `isLikelyCuid`) | testable decision logic extracted from routes |

The cookie/session boundary is **all** `auth.ts` owns by design — password and
TOTP logic live in their modules and the API routes; keep that separation.

## The session envelope (don't reshape it casually)

- Cookie `__Host-tim_session` in prod (`tim_session` in dev so `http://localhost`
  works). Value = `v3.<sessionId>.<secret>.<sig>` where `sig = HMAC-SHA256`.
- Postgres stores only `SHA-256(secret)` in `user_sessions`; expiry + revocation
  are enforced **server-side** (`getSession` rejects `revokedAt`, past
  `expiresAt`, or a secret-hash mismatch). A cookie copied elsewhere past expiry
  still fails.
- `setSessionCookie` creates the row; `clearSessionCookie` marks it revoked **and**
  overwrites the cookie with the **same attributes** (`path:'/'`, `secure` in
  prod, `__Host-` semantics) — mismatched attributes leave a stale cookie the
  browser won't overwrite.
- `SESSION_VERSION` (`v3`) and `SESSION_TTL_MS` (30d) are load-bearing: bumping
  the version invalidates every existing cookie. Say so if you change it.

## Invariants you must not break

- **Constant-time comparison for every secret/sig/hash.** `timingSafeEqual`
  (TS) on equal-length buffers, never `===`. The whole file family already does
  this (`unpack`, `safeEqualHex`, `verifyPassword`, `verifyTotpCode`,
  `verifyMagicLinkToken`). A `===` on a token is a timing oracle.
- **One secret, via `authSecret()`.** Sessions, magic links, and the TOTP
  encryption key all derive from it. Prod **fails fast** if it's unset or `<32`
  chars; dev uses an explicit unsafe fallback. Never bypass the resolver.
- **Bound + shape-check before crypto.** Cap the input length and regex-match
  before HMAC work (`unpack` caps 512 bytes; `SESSION_ID_RE`, `SESSION_SECRET_RE`).
  This keeps a forged-but-huge cookie off the CPU and the DB path.
- **Passwords:** hash/verify only through `password.ts` (scrypt `N=2^14, r=8,
  p=1`, 64-byte key, per-user 16-byte salt, self-describing
  `scrypt$v1$...$salt$hash`). Enforce `passwordPolicyError` (12–128 chars).
  On the missing-user / unset-password branch call `burnPasswordHash` so login
  timing doesn't reveal whether the account exists. Never log or store
  plaintext. Changing the scrypt params invalidates stored hashes — plan a
  rehash-on-login, don't silently break verify.
- **TOTP:** secrets are **encrypted at rest** with AES-256-GCM under a key
  derived from `authSecret()` (`encryptTotpSecret` / `decryptTotpSecret`) — a DB
  leak must not expose seeds. Verify with `minCounterExclusive =
  totpCredential.lastUsedCounter` to block replay, and **persist the returned
  counter** on success (the sign-in route updates `lastUsedCounter`). Don't widen
  the verification `window` without reason.
- **Magic links:** single-use is enforced in Postgres — `magic_link_consumed`
  keyed by `SHA-256(signature)`. Redemption must **verify, then consume + upsert
  the user in one `prisma.$transaction`** so replay fails across restarts and
  scaled instances. 15-minute TTL + future-skew rejection. `buildMagicLinkUrl`
  anchors to `NEXT_PUBLIC_APP_URL` and **refuses to mint in prod** without it
  (host-header-injection guard). `deliverMagicLink` cascades Resend → webhook →
  dev console and **never logs the link in production**.
- **Admin:** `requireAdmin()` renders `notFound()` (404, not 403) so `/admin` is
  invisible to non-admins. Admin is conferred by `ADMIN_EMAIL` matching in
  `upsertUser` (email is the natural key) — don't add a second promotion path.
- **Direct (passwordless) sign-in** is a dev/demo hatch gated by
  `directSignInAllowed` (off in prod unless `ALLOW_DIRECT_SIGNIN=1`). Keep it
  gated.

## The route layer

Auth API routes still follow the **add-api-route** order: same-origin (CSRF) →
rate limit → parse/validate (Zod) → logic, `{ ok }` responses with
`Cache-Control: no-store` on auth responses. Reference
`apps/web/src/app/api/auth/sign-in/route.ts` — note the flow: rate-limit →
`verifyPassword` (with `burnPasswordHash` on the miss branch) → TOTP gate if
`enabledAt` → `setSessionCookie`. The account flows live under
`api/account/{password,2fa/*}`; a password change should revoke other sessions.

## Schema touchpoints

`User`, `UserSession`, `TotpCredential`, `MagicLinkConsumed` are Prisma models
mirrored in the SQLAlchemy engine. Any column change is a **change-db-schema**
task (edit `schema.prisma` first, mirror `models.py` in the same commit).

## Tests

Pure functions are unit-tested with `node:test` + `tsx` (part of `pnpm test`):
`password.test.mjs`, `totp.test.mjs`, `magic-link.test.mjs`,
`auth-session.test.mjs`, `admin-guards.test.mjs`, `route-guards.test.mjs`. The
routes themselves need a live DB and aren't in CI, so **extract the decision
into a pure helper in `route-guards.ts` and test that**, then live-verify the
flow in the running app. Keep `pnpm typecheck` and `pnpm test` green.

## Push back on

Re-introducing an external auth provider (Clerk/Auth0/NextAuth) unless that is
explicitly the task — the abstraction is deliberate and swapping it is replacing
these files, not bolting a second system alongside them.
