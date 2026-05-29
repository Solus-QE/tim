---
name: change-db-schema
description: >-
  Use when changing the database schema — adding, removing, or altering a
  table, column, enum, or index. Covers tim's two-ORM rule: Prisma
  (packages/db/prisma/schema.prisma) is the source of truth and must be
  mirrored by hand in SQLAlchemy (apps/engine/engine/db/models.py) in the
  SAME commit, plus the column-mapping idiom, the Decimal-for-money rule, and
  the generate/push steps.
---

# Changing the schema

There are **two ORMs over one Postgres** and no codegen between them — the
schema is hand-mirrored on purpose (`docs/architecture.md` explains why). If
you change one side and not the other, the engine and web silently disagree.

## The rule

1. **Edit `packages/db/prisma/schema.prisma` first** — source of truth, owns
   migrations.
2. **Mirror it in `apps/engine/engine/db/models.py` in the same commit**,
   field-for-field.
3. **Regenerate + apply:**
   - `pnpm db:generate` (Prisma client types)
   - `pnpm db:push` (dev) or `pnpm db:migrate` (to create a migration file).
     Both wrap `dotenv -e ../../.env`.
4. `pnpm typecheck` (web + db) and `pnpm test` must stay green.

## The SQLAlchemy mirror idiom

Prisma uses camelCase columns; the Python side maps snake_case attrs to the
real camelCase column names. Copy the pattern already in `models.py`:

```python
class TraderProfileRow(Base):
    __tablename__ = "trader_profiles"        # == Prisma @@map("trader_profiles")
    id: Mapped[str] = mapped_column(String, primary_key=True)
    # snake_case attr -> real DB column name as first positional arg:
    public_slug: Mapped[str] = mapped_column("publicSlug", String, unique=True, nullable=False)
    performance_fee_share: Mapped[Decimal] = mapped_column("performanceFeeShare", Numeric(5, 4), nullable=False)
    status: Mapped[TraderStatus] = mapped_column(_pg_enum(TraderStatus, "TraderStatus"), nullable=False)
```

- **Row suffix:** persisted models are `<Name>Row` to avoid colliding with
  domain dataclasses (e.g. `TradeRow` the DB row vs `Trade` the hashing
  struct in `verification/hash_chain.py`). A few older models omit the suffix
  (`PerformanceSnapshot`, `AllocationIntent`, `LetterOfIntent`,
  `EmailSubscription`) — match the file, don't rename.
- **Enums:** add a Python `enum.Enum` whose values match the Prisma enum
  byte-for-byte, then bind via `_pg_enum(MyEnum, "PrismaEnumName")` — it
  passes `create_type=False` because Prisma already created the type.
- **Composite constraints:** mirror Prisma `@@unique([...])` with
  `__table_args__ = (UniqueConstraint("camelA", "camelB", name="..."),)`.
- **The Python service never migrates** — it only reads/writes tables Prisma
  created. No `Base.metadata.create_all()`.

## Money / decimals

Any monetary or quantity column is `Decimal` in Prisma (`@db.Decimal(p,s)`)
and `Numeric(p, s)` in SQLAlchemy. **Never `Float`/`Double`.** The hash chain
serializes decimals by value (`Decimal("25") == Decimal("25.00000000")`), so
a float column would corrupt verification.

## After the change

Update the data-model section of `docs/architecture.md` and the relevant rows
in `docs/codebase-map.md` if you added/removed a table, and extend the
matching test. If the new table feeds the engine, wire its relationships into
the SQLAlchemy side too.
