# @tim/db

Source of truth for the database schema. Owned by Prisma; the Python engine
reads the same tables via SQLAlchemy models that mirror this schema.

## Commands

```bash
pnpm db:generate   # regenerate Prisma client after schema changes
pnpm db:push       # push schema to dev DB (no migration history)
pnpm db:migrate    # create a migration (use when ready to commit a change)
pnpm db:studio     # open Prisma Studio
```

## Adding tables / fields

1. Edit `prisma/schema.prisma`.
2. Run `pnpm db:push` against your local DB to apply.
3. Run `pnpm db:generate` to regenerate the typed client.
4. Update the Python mirror in `apps/engine/engine/db/models.py`.
5. Commit both together.

## Why two ORMs

Prisma owns the schema and serves the Next.js app (typed JS client).
SQLAlchemy in the Python service uses the same tables — it does not own
migrations, only reads/writes them. The Python models are kept in sync by
hand for clarity (they're not auto-generated). When you add a column, add
it in both files in the same commit.
