---
name: add-api-route
description: >-
  Use when adding or modifying a Next.js API route under
  apps/web/src/app/api/ (any route.ts handling POST/PUT/DELETE, or a
  state-changing GET). Encodes tim's required request-guard order and shared
  helpers: CSRF same-origin, rate limiter, session/admin guard, Zod
  validation with slug/cuid regexes, engine calls via lib/engine.ts, and the
  admin_audit write. Follow it so a new route matches the existing ~20 and
  can't skip a security step.
---

# Adding / changing a web API route

Routes live at `apps/web/src/app/api/<path>/route.ts` (App Router file
routing). **Web owns DB writes**; the Python engine is reached only through
`apps/web/src/lib/engine.ts`, never `fetch`ed inline. Full rationale for each
guard is in `docs/security.md` — this skill is the procedure.

Reference implementations: `apps/web/src/app/api/intent/route.ts` (session +
engine-free) and `apps/web/src/app/api/admin/trader/[id]/[decision]/route.ts`
(admin + audit).

## Required order (do not reorder)

```ts
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';            // or requireAdmin
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { isLikelyCuid } from '@/lib/route-guards';       // when taking an id param

const Body = z.object({
  traderSlug: z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, 'Invalid trader slug'),
  amountUsd: z.number().int().min(10_000).max(100_000_000),  // Decimal(20,2): no floats
});
const RL = { limit: 30, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  // 1. CSRF — refuse cross-origin state changes.
  if (!isSameOrigin(req)) return originRejectedResponse();

  // 2. Auth — requireSession() (any user) or requireAdmin() (admin only).
  const { user } = await requireSession();

  // 3. Rate limit — per (bucket, hashed-ip[+userId]).
  const rl = rateLimit({ bucket: 'intent:upsert', identifier: clientIdFromRequest(req, user.id), ...RL });
  if (!rl.ok) return rateLimitResponse(rl);

  // 4. Parse + validate. Bad JSON → 400; failed schema → 400 w/ issues[0].message.
  let raw: unknown;
  try { raw = await req.json(); }
  catch { return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 }); }
  const parsed = Body.safeParse(raw);
  if (!parsed.success)
    return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input' }, { status: 400 });

  // 5. Business logic (Prisma). Return { ok: true } on success.
}
```

## Rules

- **CSRF first, always.** `isSameOrigin(req)` before anything else on every
  non-GET route. Legit server-to-server callers hit the secret-gated engine,
  not these routes.
- **Auth before rate limit**, so the rate-limit identifier can fold in
  `user.id` and an unauthenticated flood still hits a guard.
- **Validate ids from URL params** with `isLikelyCuid(id)` and slugs with
  `/^[a-z0-9-]+$/` *before* they reach Prisma.
- **Money is `Decimal` in the DB.** Validate USD as `z.number().int()` (or a
  string) — never let a float reach a `Decimal(20,2)` column.
- **Normalise with Zod** `.transform().pipe()` (lowercase/trim emails, strip
  ASCII control chars on free text that gets persisted — see the `notes`
  field in `intent/route.ts`).
- **Reach the engine only via `lib/engine.ts`** (`verifyTrader`,
  `getMirrorReplay`, `runStress`, `compareStress`, `buildChain`,
  `importFromAlpaca`, …). It attaches the shared secret for mutating calls and
  a per-call timeout. Never `fetch(ENGINE_URL...)` directly in a route.
- **Admin actions write an audit row in the same transaction** as the change
  (append-only `admin_audit`, so the log can't drift from the status):
  ```ts
  await prisma.$transaction([
    prisma.traderProfile.update({ where: { id }, data: { status: newStatus } }),
    prisma.adminAudit.create({ data: {
      adminUserId: session.user.id, adminEmail: session.user.email,
      action: `trader.${decision}`, targetId: id,
      details: { traderSlug: trader.publicSlug, priorStatus: trader.status, newStatus },
    } }),
  ]);
  ```
- **Response shape:** `{ ok: true, ... }` on success; `{ ok: false, error }`
  with the right status otherwise (400 bad input, 403 cross-origin, 404 not
  found, 409 precondition, 429 rate limited, 500 caught). `requireSession` /
  `requireAdmin` handle their own redirects/404s.

## Tests

The routes need a session + live DB, so they aren't end-to-end tested in CI.
Extract pure decisions into `lib/route-guards.ts` and test them there:
`apps/web/tests/route-guards.test.mjs`, `admin-guards.test.mjs`,
`auth-session.test.mjs` (run via `node:test` + `tsx`, part of `pnpm test`).

Then keep `pnpm typecheck` and `pnpm test` green, and live-verify the route
against the running app (if it calls the engine, see the **verify-engine-page**
skill for the port trap).
