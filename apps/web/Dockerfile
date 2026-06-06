# syntax=docker/dockerfile:1
# =============================================================================
# Next.js web app — production image (standalone output).
#
# Build from the REPO ROOT (the build context must include the whole monorepo
# so the @tim/db workspace package and the Prisma schema are available):
#   docker build -f apps/web/Dockerfile -t tim-web .
#
# Debian "slim" (not alpine) on purpose: Prisma's query engine links against
# glibc + openssl; alpine's musl needs a different engine target and is a
# classic source of "PrismaClientInitializationError" at runtime.
# =============================================================================

# Node 22: the repo pins pnpm@11.5.0 (via packageManager), which requires
# Node >= 22.13 (it uses the node:sqlite builtin). 20-slim fails at corepack.
FROM node:22-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV NEXT_TELEMETRY_DISABLED=1
# openssl: Prisma engine runtime dep. ca-certificates: outbound TLS (Alpaca, Resend).
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app

# ---- Build stage: install all deps, generate Prisma client, build Next ----
FROM base AS build
# The whole repo (minus .dockerignore). Simpler + more reliable for a pnpm
# workspace than copying each package.json; .dockerignore keeps it lean.
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
# Prisma client must be generated before `next build` (web imports @tim/db).
# Call prisma directly to bypass the dotenv-cli wrapper in the package script,
# which expects a root .env that doesn't exist in the image.
RUN pnpm --filter @tim/db exec prisma generate

# NEXT_PUBLIC_* values are inlined at build time, so the public app URL must be
# known here. Override per environment: --build-arg NEXT_PUBLIC_APP_URL=https://yourdomain
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL

# Next's "collect page data" step evaluates route modules at build time, and
# several validate server-only secrets at module load (AUTH_SECRET >= 32 chars,
# ENGINE_SHARED_SECRET non-default). Supply throwaway BUILD-ONLY values so the
# build completes. These are NOT used at runtime: non-public server env is read
# at runtime from the real process environment, which the platform injects.
ENV ENGINE_SHARED_SECRET=build-only-placeholder-override-at-runtime
ENV AUTH_SECRET=build-only-placeholder-override-at-runtime-0123456789
# This app statically generates its public pages, which read the DB at build
# time. Point this at a reachable database during the build (on Render/Vercel,
# the managed DB's URL; locally, the Postgres on the host). It is build-time
# only; the runtime DATABASE_URL is injected separately by the platform.
ARG DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build
ENV DATABASE_URL=$DATABASE_URL

# Build invokes next directly (the package script wraps next in dotenv-cli).
RUN pnpm --filter @tim/web exec next build

# Stage the Prisma query engine for the runtime image. Next's standalone output
# bundles the Prisma JS client but does NOT trace the dynamically-loaded native
# engine (.so.node), so a runtime DB query throws "could not locate the Query
# Engine". Copy it to a fixed dir; the runner places it where Prisma searches.
# Glob keeps this independent of the pnpm-hashed path / prisma version.
RUN mkdir -p /prisma-engine \
  && cp /app/node_modules/.pnpm/@prisma+client*/node_modules/.prisma/client/libquery_engine-*.so.node /prisma-engine/

# ---- Runtime stage: copy only the standalone server + static assets ----
FROM base AS runner
ENV NODE_ENV=production
# Run as an unprivileged user.
RUN groupadd --system --gid 1001 nodejs \
  && useradd --system --uid 1001 --gid nodejs nextjs

# Standalone bundle (traced node_modules + the monorepo server entry). With the
# monorepo trace root, this unpacks to ./apps/web/server.js + ./node_modules.
COPY --from=build --chown=nextjs:nodejs /app/apps/web/.next/standalone ./
# Static assets are NOT part of standalone — copy them explicitly. (This app has
# no public/ directory, so there is nothing else to copy.)
COPY --from=build --chown=nextjs:nodejs /app/apps/web/.next/static ./apps/web/.next/static
# Prisma native query engine (see the build stage). Placed in a path Prisma
# searches relative to the app bundle.
COPY --from=build --chown=nextjs:nodejs /prisma-engine/ ./apps/web/.prisma/client/

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
# The standalone entrypoint lives under apps/web because of the monorepo trace root.
CMD ["node", "apps/web/server.js"]
