# Infrastructure

Deployment configuration and local-dev infrastructure helpers.

## Local development Postgres

```bash
docker compose -f infra/docker-compose.yml up -d
```

Brings up Postgres 16 on `localhost:5432` with credentials matching
`.env.example`. Data is persisted in a named volume so it survives
`docker compose down`. Use `docker compose -f infra/docker-compose.yml down -v`
to wipe everything.

If you can't run Docker, point `DATABASE_URL` in `.env` at a hosted
Postgres (Neon and Supabase both have generous free tiers).

## Production deploys (Phase 1+)

- `apps/web` → Vercel via project's GitHub integration. PR previews per
  branch.
- `apps/engine` → Fly.io. Will live in `infra/engine/fly.toml`.
- Postgres → Neon (with a branch per Vercel preview).

These targets are documented but not yet wired. Phase 1 will add the
deploy configs and CI workflows.
