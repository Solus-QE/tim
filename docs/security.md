# tim — Security posture

Last updated: 2026-06-01.

> The platform's whole product is trust (hash chain, verified track records).
> Anything that lets an attacker forge requests, scrape data, pollute the
> user table, or impersonate a user directly damages the thesis. The pieces
> below are load-bearing — don't silently undo them. When you add a route,
> follow the checklist at the bottom (and the **add-api-route** skill).

## Headers + transport

Security headers in `apps/web/next.config.ts`: strict CSP (`frame-ancestors
'none'`, `frame-src 'none'`, `child-src 'none'`, `object-src 'none'`, no
inline scripts beyond what Next requires), HSTS preload
(`max-age=63072000`), `X-Frame-Options: DENY`, `X-Content-Type-Options:
nosniff`, `X-DNS-Prefetch-Control: off`, COOP/CORP same-origin,
Permissions-Policy locking camera/mic/geolocation/etc, `Referrer-Policy:
strict-origin-when-cross-origin`. `poweredByHeader: false`.

## Request-level guards (every `/api/*` route)

- **CSRF** — `apps/web/src/lib/csrf.ts` `isSameOrigin(req)` matches the
  Origin/Referer host against the request host. Every state-changing route
  calls it first; cookies are `sameSite=lax`.
- **Rate limiter** — `apps/web/src/lib/rate-limit.ts`: in-process fixed-window
  per `(bucket, hashed-ip[+userId])`. `clientIdFromRequest` hashes the IP
  (truncated SHA-256) so raw IPs never sit in memory. Swap to Upstash later;
  the call shape stays.
- **Pure-function guards** — `apps/web/src/lib/route-guards.ts`:
  `isLikelyCuid`, `safeFilenameFromSlug`, `directSignInAllowed`,
  `isSelfTarget`, `isConfiguredAdminEmail`, `wouldRemoveLastAdmin`,
  `isValidAdminDecision`. Each used by ≥1 route and unit-tested
  (`apps/web/tests/route-guards.test.mjs`, `admin-guards.test.mjs`).

## Auth

Custom, no external provider — full mechanism in `docs/architecture.md`
(Auth & sessions). Security-relevant properties:

- **Session cookie + DB session** (`apps/web/src/lib/auth.ts`):
  HMAC-SHA256 signed cookie envelope, `__Host-` prefix in prod,
  `httpOnly` + `sameSite=lax` + `Secure` in prod. The cookie carries a
  session id plus a random secret; Postgres stores only SHA-256(secret) in
  `user_sessions`, with absolute expiry and `revokedAt` for immediate logout
  / credential-change revocation.
- **Passwords** (`apps/web/src/lib/password.ts`): scrypt hashes with per-user
  random salt, 12-character minimum, 128-character max, generic login failure
  messages, and dummy hash work for missing users / unset passwords to reduce
  timing signal.
- **TOTP 2FA** (`apps/web/src/lib/totp.ts`): authenticator-app TOTP (RFC 6238
  shape, SHA-1/30s/6 digits), secrets encrypted with AES-256-GCM under an
  `AUTH_SECRET`-derived key, replay blocked by `lastUsedCounter`.
- **Magic link** (`apps/web/src/lib/magic-link.ts`): HMAC-signed, 15-min TTL,
  future-issue rejection, single-use via the `magic_link_consumed` table
  (`SHA-256(signature)` unique key, no full bearer token stored). Delivery
  never logs the link in prod. Link anchored to
  `NEXT_PUBLIC_APP_URL`, not the request Host header (defends against Host
  header injection redirecting magic links to an attacker origin). Magic links
  now serve email verification and recovery, not the only auth factor.
- **Direct (non-magic-link) sign-in** is off in prod unless
  `ALLOW_DIRECT_SIGNIN=1` (`directSignInAllowed`). A test pins the regression.

## Production fail-fast

- **Engine shared secret** required in prod: `apps/engine/engine/config.py`
  raises at boot if `PYTHON_ENV/APP_ENV/ENVIRONMENT=production` and
  `ENGINE_SHARED_SECRET` is still the dev fallback. Tested in
  `apps/engine/tests/test_config_guards.py`.
- **Web also fail-fasts** on the missing engine secret in prod —
  `apps/web/src/lib/engine.ts` `resolveEngineSecret()`.
- **`AUTH_SECRET`** required ≥32 chars in prod, centralised in
  `apps/web/src/lib/auth-secret.ts` so `auth.ts` and `magic-link.ts` can't
  drift.
- **Engine CORS** fails closed in prod if `ENGINE_ALLOWED_ORIGINS` is unset
  (`apps/engine/engine/main.py`).

## Input validation

- **Slug regex `^[a-z0-9-]+$`** on every route taking a `traderSlug`.
- **Cuid regex `^c[a-z0-9]{20,30}$`** on every admin id from a URL param,
  before Prisma.
- **Email** normalised trimmed-lowercase via Zod `transform().pipe()` and
  `.max(254)` (RFC 5321) on subscribe / sign-in / magic-link.
- **LOI signature strips ASCII control chars** so a signer can't smuggle a
  forged `[LOI-SIGNED ...]` marker into the `allocation_intents.notes`
  breadcrumb.
- **Slug filenames sanitised** before `Content-Disposition` interpolation
  (CRLF-injection defense) — `safeFilenameFromSlug`.
- **CSV export defangs formula prefixes** (`= + - @ \t \r`) in
  `apps/web/src/app/api/admin/subscriptions/export/route.ts` so an attacker
  can't exfiltrate the downloading admin's data via `=HYPERLINK(...)`.

## Audit + observability

- **Admin actions write `admin_audit`** (Prisma `AdminAudit` + SQLAlchemy
  `AdminAuditRow`): append-only, FK-less `adminUserId` + email snapshot so
  rows survive user deletion, written atomically with the status change via
  `prisma.$transaction`. One indexed SELECT answers "who approved this trader,
  and when?"
- **Magic-link redemptions write `magic_link_consumed`** atomically with user
  upsert, so a replayed email link fails across restarts and horizontally
  scaled web instances.
- **Sessions write `user_sessions`** and store only a session-secret hash; the
  cookie secret is never persisted in plaintext. Password/2FA changes revoke
  other sessions.
- **Error boundary** `apps/web/src/app/error.tsx` hides stack traces; shows a
  digest for support correlation.

## Engine boundary

- **Constant-time secret compare** via `hmac.compare_digest` in
  `apps/engine/engine/routes/_auth.py` (`require_engine_secret`).
- **Engine-side rate limiter** `apps/engine/engine/routes/_rate_limit.py` on
  the public stress routes (`stress:run` 30/min, `stress:compare` 15/min,
  `stress:interview` 60/min) — so exposing the engine port isn't one config
  change away from a DoS surface.
- **Body-size cap** (8 MB) middleware in `main.py`; `allow_credentials=False`
  (no cookies cross the boundary).
- **No mutating endpoint without `require_engine_secret`.** Verify + mirror +
  stress are read-only over the chain.

## Reliability

All engine HTTP calls have **per-call timeouts** (`apps/web/src/lib/engine.ts`
`fetchWithTimeout`): verify/mirror/stress-misc 5s, stress run 10s, stress
compare 20s, chain build 15s, Alpaca import 20s. Prevents a hung engine (a
slow Alpaca API response, stuck query) from tying up Vercel function slots.

## Checklist: adding a new route

(The **add-api-route** skill has the code skeleton.)

1. `isSameOrigin(req)` — refuse cross-origin POSTs.
2. `requireSession()` / `requireAdmin()` if not public.
3. `rateLimit({ bucket, identifier: clientIdFromRequest(req, userId), limit, windowMs })`.
4. Zod schema with `.transform().pipe()` for normalisation; `/^[a-z0-9-]+$/`
   for slugs; `isLikelyCuid()` for ids from URL params.
5. Engine calls only via `lib/engine.ts` (`fetchWithTimeout`).
6. Admin actions: write `admin_audit` inside the same `$transaction` as the
   change.
