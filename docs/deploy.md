# Deploying Sisul (web + engine + Postgres) behind Cloudflare

This is the production hosting runbook. It targets **high traffic** and **strong
security** by (a) keeping the FastAPI engine a **private** service with no public
URL, (b) putting **Cloudflare** in front of the web app for TLS + WAF/DDoS +
edge caching, and (c) shipping both apps as containers so the deploy is
host-agnostic.

The containers are real and tested: `apps/web/Dockerfile`,
`apps/engine/Dockerfile`, and `infra/docker-compose.prod.yml` build and run the
whole stack locally with the engine private and `/api/healthz` green.

> Pre-license note: Sisul is a pre-license, demo-only product. A public
> "marketplace connecting traders with accredited investors" can constitute
> general solicitation of securities. Keep the DEMO banners, and gate the site
> (Cloudflare Access password, or `robots` noindex) until `docs/regulatory.md`
> is cleared. See "Gate it" below.

---

# Two ways to deploy

- **Free MVP tier (start here):** web on **Vercel**, engine on **Render free**,
  Postgres on **Neon**. $0, code stays private, auto-deploys on every push. The
  public site never cold-starts. This is documented immediately below.
- **Paid all-Render HA (scale up later):** everything on Render with a *private*
  engine + managed Postgres + autoscaling, behind Cloudflare. Documented from
  "## The shape" onward. `render.yaml` in the repo is now the free engine-only
  blueprint; its header comment explains how to grow into the HA topology.

---

# Free MVP tier — Vercel + Render + Neon

Topology (only the website is internet-facing; the engine has a public URL but
is gated):

| Piece | Home | Public? |
|---|---|---|
| web (Next.js, `apps/web`) | **Vercel** Hobby | yes (the site) |
| engine (FastAPI, `apps/engine`) | **Render** free web service | yes, secret + CORS gated |
| Postgres | **Neon** free | no (credentials) |

Why this split: Vercel is purpose-built for Next.js and never cold-starts, so
the public site is always instant; Vercel can't run the long-lived FastAPI
server, so the engine stays a container on Render free; Render's free Postgres
**expires ~30 days after creation**, so the database is **Neon** (free +
persistent). All data lives in Postgres (the engine writes no local files), so
Neon gives the same persistence as local dev.

**Cold-start caveat:** the Render free engine sleeps after ~15 min idle; the
first `/verify` `/mirror` `/stress` call then takes ~30-60s to wake. The landing
and all anonymous pages are on Vercel and never sleep. Optional later fixes: a
free uptime pinger on the engine, or upgrade the engine to Render Starter
(~$7/mo).

## 1. Neon (Postgres)

Create a free Neon project. Copy **both** connection strings from the dashboard:

- **Pooled** (host contains `-pooler`) — used by Vercel's serverless web app.
- **Direct** (no `-pooler`) — used by the Render engine and by the one-time
  schema push. The engine uses server-side prepared statements (psycopg), which
  the pooled pgbouncer endpoint breaks.

Both include `?sslmode=require`; keep it. Prisma (`postgresql://`) and the engine
(rewrites to `postgresql+psycopg://` itself) both accept it.

## 2. Secrets

```powershell
# AUTH_SECRET (>= 32 chars) and ENGINE_SHARED_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

`ENGINE_SHARED_SECRET` must be the **same value** on Vercel and Render (the two
platforms can't auto-share it). The engine refuses to boot on Render with the
default value; the web refuses an `AUTH_SECRET` under 32 chars.

## 3. GitHub

Render and Vercel both deploy from GitHub (private repos are fine on both free
tiers — your code is not made public). The repo's current `origin` is a
self-hosted Gitea, which neither platform can watch, so push the deploy branch
to your GitHub repo and connect that:

```powershell
git remote add github https://github.com/<you>/<repo>.git
git push github <branch>:main   # both platforms auto-deploy the branch they track
```

## 4. Vercel (web app)

Import the GitHub repo, then:

1. **Root Directory** = `apps/web`. Vercel auto-detects Next.js. Ensure
   **"Include files outside the Root Directory in the Build Step"** is enabled
   (needed so the `@tim/db` workspace + Prisma schema are present; Vercel usually
   auto-enables this for a detected pnpm workspace).
2. The build command is pinned by `apps/web/vercel.json`
   (`prisma generate` then `next build`, bypassing the repo's `dotenv -e
   ../../.env` wrappers, which have no root `.env` on Vercel). The build is
   DB-free (every route is dynamic), so no live DB is needed at build.
3. **Environment variables** (Production):
   - `DATABASE_URL` = Neon **pooled** string
   - `AUTH_SECRET` = generated above
   - `ENGINE_SHARED_SECRET` = generated above (same value as Render)
   - `ENGINE_URL` = the Render engine's public URL, e.g.
     `https://tim-engine.onrender.com` (Render shows the exact host)
   - `NEXT_PUBLIC_APP_URL` = `https://www.sisul.app`
   - (email, optional) `RESEND_API_KEY`, `MAIL_FROM`
   - (gate, recommended pre-license) `SITE_PASSWORD` (+ optional `SITE_USER`)

## 5. Render (engine)

New > Blueprint on the same repo uses `render.yaml` (the free engine-only
blueprint), or create one free web service manually: runtime Docker,
Dockerfile `apps/engine/Dockerfile`, context `.`. Set the `sync: false` vars:

- `ENGINE_SHARED_SECRET` = the same value as Vercel
- `ENGINE_ALLOWED_ORIGINS` = `https://www.sisul.app`
- `DATABASE_URL` = Neon **direct** string

`PORT`/`ENGINE_PORT` (pinned to 10000), `ENGINE_HOST`, `PYTHON_ENV`, and
`ALPACA_BACKEND=mock` are already set by the blueprint.

## 6. Schema + demo data

The images don't ship the Prisma CLI, so push the schema once from your machine
against Neon's **direct** string, then seed the labeled DEMO traders:

```powershell
$env:DATABASE_URL = "<neon DIRECT string>"; pnpm db:push
$env:DATABASE_URL = "<neon DIRECT string>"; pnpm seed:trader -- --rebuild
```

Schema changes later = re-run `pnpm db:push`.

## 7. Point www.sisul.app at Vercel (Cloudflare DNS)

1. In **Vercel** > project > Domains, add `www.sisul.app` (and `sisul.app`; set
   `www` as primary so the apex redirects to it). Vercel shows a DNS target.
2. In **Cloudflare DNS**, add `CNAME www -> <vercel target>` (typically
   `cname.vercel-dns.com`), and the apex record Vercel specifies.
3. Keep the records **DNS-only (grey cloud)**. Vercel terminates TLS, issues the
   cert, and serves its own CDN/DDoS protection — the simplest, most reliable
   path, and it avoids Cloudflare/Vercel double-proxy + cert-issuance conflicts.
   `.app` is an HTTPS-only (HSTS-preloaded) TLD; Vercel's automatic cert
   satisfies that.
4. *(Only if you specifically want Cloudflare's WAF in front)* switch the record
   to **Proxied** and set Cloudflare SSL/TLS to **Full (strict)** — but do this
   **after** Vercel shows the domain as Valid, so cert issuance isn't blocked.

## 8. Verify

- `https://www.sisul.app` loads instantly with valid TLS.
- `curl https://www.sisul.app/api/healthz` -> 200 with `db` ok and `engine` ok
  (allow one retry if the engine was asleep).
- A seeded DEMO trader profile renders its verify/mirror/stress panels (proves
  Vercel web -> Render engine -> Neon).
- Push a trivial commit -> Vercel and Render both auto-redeploy.

---

The remainder of this document is the **paid all-Render HA** path. It is the
scale-up target, not required for the free MVP above.

---

## The shape

Three services; **only the web app is public**:

| Service | Image | Public? | Talks to |
|---|---|---|---|
| web (Next.js) | `apps/web/Dockerfile` | yes (behind Cloudflare) | engine (private), Postgres |
| engine (FastAPI) | `apps/engine/Dockerfile` | **no** (private network) | Postgres |
| Postgres | managed | no | — |

The browser only ever reaches the web app. The web app calls the engine
server-side over the platform's private network; the `ENGINE_SHARED_SECRET`
header is defense-in-depth on top of that.

The web build is **database-free** (every route renders dynamically — see
`apps/web/src/app/layout.tsx`), so images build anywhere with no build-time DB
access. Scale for anonymous traffic comes from Cloudflare caching the HTML at
the edge, not from prerendering.

---

## 0. Validate locally first (optional but recommended)

```powershell
# Build + run the full prod-shaped stack (engine stays private).
docker compose -f infra/docker-compose.prod.yml up --build -d
# One-time schema push to the local DB (the images don't ship the Prisma CLI):
$env:DATABASE_URL = "postgresql://tim:tim@localhost:5432/tim"; pnpm db:push
# Both checks should be "ok":
curl http://localhost:3000/api/healthz
docker compose -f infra/docker-compose.prod.yml down
```

---

## 1. Generate secrets

```powershell
# AUTH_SECRET (>= 32 chars) and ENGINE_SHARED_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

The engine refuses to boot in production with the default `ENGINE_SHARED_SECRET`,
and the web app refuses an `AUTH_SECRET` under 32 chars — both intentional.

---

## 2. Deploy (recommended: Render)

> **Prerequisite — GitHub.** Render connects to GitHub/GitLab.com/Bitbucket, not
> a self-hosted git host. Push this repo to a (private) GitHub repo first:
> ```powershell
> git remote add github https://github.com/<you>/sisul.git
> git push github main
> ```
> Then connect that GitHub repo to Render below. (Alternative without GitHub:
> build the two images in CI, push to a registry, and create the services as
> "Deploy an existing image" — but the GitHub path gives you auto-deploy.)

Render is the least-ops platform that supports a true **private service** for
the engine. `render.yaml` (repo root) is a Blueprint for exactly this topology.

1. Push the repo to GitHub. In Render: **New > Blueprint**, point it at the repo.
   It creates `tim-web` (public), `tim-engine` (private `pserv`), and `tim-db`.
2. Set the `sync: false` env vars in the dashboard:
   - `tim-web` -> `NEXT_PUBLIC_APP_URL` = `https://app.yourdomain.com`
   - `tim-web` -> `ENGINE_URL` = the engine's **internal** URL **with scheme**,
     e.g. `http://tim-engine:8000` (copy the exact internal host from the
     `tim-engine` service page).
   - `tim-engine` -> `ENGINE_ALLOWED_ORIGINS` = `https://app.yourdomain.com`
   - (email) `tim-web` -> `RESEND_API_KEY`, `MAIL_FROM` (see step 4).
   `AUTH_SECRET` and `ENGINE_SHARED_SECRET` are generated by Render and shared
   automatically (engine generates, web copies via `fromService`).
3. **Migrate the schema** once against `tim-db` (images don't include the Prisma
   CLI). From your machine, using `tim-db`'s **external** connection string:
   ```powershell
   $env:DATABASE_URL = "<tim-db external connection string>"; pnpm db:push
   ```
   (Optional) seed demo traders: `pnpm seed:trader -- --rebuild`.
4. The web service health check is `/api/healthz`; it goes green once the DB has
   a schema and the engine is reachable.

> **Fly.io alternative** (more scale knobs, multi-region; more ops): deploy two
> Fly apps from the same Dockerfiles. Keep the engine off the public internet by
> not allocating it a public IP and calling it over Fly's private `.internal`
> 6PN address (`http://tim-engine.internal:8000`). Use Fly Postgres or Neon.
> Everything else (secrets, Cloudflare, migrate) is identical.

---

## 3. Point your Cloudflare domain at it

1. **DNS**: add a `CNAME` for your app host (e.g. `app`) to the platform's
   target (Render shows it when you add a custom domain to `tim-web`). Add the
   custom domain on the web service so it provisions a cert.
2. **Proxy**: leave the record **Proxied** (orange cloud) to get Cloudflare's
   WAF/DDoS/CDN.
3. **SSL/TLS mode**: set to **Full (strict)** (the origin has a valid cert).
   Never "Flexible" — it causes redirect loops and is insecure.
4. **Edge caching for scale**: add a Cache Rule that caches HTML for anonymous
   visitors (e.g. cache when the `tim_session` cookie is absent), with a short
   edge TTL. This serves the bulk of read traffic from Cloudflare, so the
   origin handles mostly authenticated/dynamic requests.

The web app already sends HSTS + a strict CSP (`apps/web/next.config.ts`); keep
Cloudflare from downgrading those (don't enable features that rewrite HTML).

---

## 4. Email (magic-link sign-in)

Sign-in uses magic links. Without a mailer they only print to the server log —
acceptable for a gated preview, not for real users.

1. Create a Resend account; verify your domain by adding the DNS records Resend
   gives you **in Cloudflare**.
2. Set `RESEND_API_KEY` and `MAIL_FROM` (e.g. `Sisul <auth@yourdomain.com>`) on
   `tim-web`.

---

## 5. Gate it until cleared (pre-license)

Built-in gate (recommended, zero extra config): set `SITE_PASSWORD` on `tim-web`
(and optionally `SITE_USER`, default `sisul`). The whole site then requires that
password (HTTP Basic auth) and is `noindex`ed; the health check stays open.
Unset `SITE_PASSWORD` on launch day to go public. See `apps/web/src/middleware.ts`.

Alternatives: **Cloudflare Access** (email/OTP policy in front), or just rely on
the `noindex` that the built-in gate already applies.

---

## 6. Going to real Alpaca paper, later

No code change — set on `tim-engine`: `ALPACA_BACKEND=paper`,
`ALPACA_API_KEY_ID`, `ALPACA_API_SECRET_KEY` (Alpaca paper keys). See
`docs/alpaca-setup.md`. Real money (Broker API) is a separate, license-gated
effort — see `docs/transition-to-live.md`; `LICENSED_LIVE_ENABLED` is a tripwire
that refuses to boot until that path is built.

---

## Env var reference

**web (`tim-web`)**

| Var | Required | Notes |
|---|---|---|
| `NODE_ENV` | yes | `production` |
| `NEXT_PUBLIC_APP_URL` | yes | public https origin; also a build arg for OG/absolute links |
| `AUTH_SECRET` | yes | >= 32 chars; stable across instances/restarts |
| `ENGINE_SHARED_SECRET` | yes | must match the engine's |
| `ENGINE_URL` | yes | engine internal URL incl. `http://` |
| `DATABASE_URL` | yes | managed Postgres |
| `RESEND_API_KEY`, `MAIL_FROM` | prod | magic-link email |
| `SITE_PASSWORD` (+ `SITE_USER`) | pre-license | turns on the password gate + noindex; unset to go public |

**engine (`tim-engine`)**

| Var | Required | Notes |
|---|---|---|
| `PYTHON_ENV` | yes | `production` (enables boot guards) |
| `ENGINE_HOST` / `ENGINE_PORT` | yes | `0.0.0.0` / `8000` |
| `ENGINE_SHARED_SECRET` | yes | must match the web's |
| `ENGINE_ALLOWED_ORIGINS` | yes | comma-separated public web origin(s) |
| `DATABASE_URL` | yes | same Postgres |
| `ALPACA_BACKEND` | yes | `mock` (default), later `paper` |
| `LICENSED_LIVE_ENABLED` | no | leave unset/false — tripwire, see above |

---

## Notes / gotchas baked into the images

- **Node 22 + Debian slim, not alpine.** The repo pins `pnpm@11.5.0` (needs Node
  22), and Prisma's query engine wants glibc/openssl — alpine's musl needs a
  different engine target.
- **Prisma engine copy.** Next's standalone trace omits the native query engine
  `.so`; the web Dockerfile copies it explicitly into `apps/web/.prisma/client`.
  Keep build and runtime on the same Debian base so the engine target matches.
- **Build-only placeholder secrets.** The web build sets throwaway
  `AUTH_SECRET` / `ENGINE_SHARED_SECRET` so module-load guards pass during
  `next build`. They live only in the build stage (not the final image); the real
  values are injected at runtime. (Docker prints a benign "secrets in ENV"
  advisory for these.)
