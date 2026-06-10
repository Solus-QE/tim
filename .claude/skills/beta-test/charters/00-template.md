# Charter NN: <Area title>

Area id: `<slug>` (what `/beta-test <slug>` matches)
Depends on: <"preflight only" | other charters' data, with a self-contained fallback>

## Purpose

One paragraph: the user journey this charter protects and why it matters.

## Prerequisites

- Accounts to create, with the exact throwaway email pattern
  (`beta-<area>-<n>@test.local`, password `BetaTest!<area>-2026`), or
  "anonymous" if none.
- Seed-data assumptions (e.g. a demo trader like `demo-quantflow` exists in
  the marketplace; if not, preflight runs `pnpm seed:trader`).

## Steps

Each step is: an action (navigate / click / fill, described by visible role
or label, never by CSS selector), then one or more `Expect:` assertions that
a `take_snapshot` can verify. Number them; the findings `checks` array maps
one entry per numbered step.

1. Navigate to `http://localhost:3000/<url>`; take_snapshot.
   Expect: <concrete assertion about visible text or elements>.
2. Click <element by role/label>; fill <field label> with <value>; submit.
   Expect: <outcome copy or state change>.

## Record

- Screenshot points (which steps to screenshot, named `<area>-<step>.png`).
- Console: `list_console_messages` at the listed points; report ERROR level
  only — ignore HMR/devtools/React dev-mode noise.
- Network: `list_network_requests` failures (4xx/5xx) that the charter did
  not deliberately provoke.

## Known gotchas

- Symptoms that are environment problems, not product bugs (e.g. engine
  unreachable), and what to recheck before filing them.
