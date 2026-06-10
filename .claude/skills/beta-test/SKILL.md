---
name: beta-test
description: >-
  Use when the user asks to beta test the site, run /beta-test <area>, or
  /beta-test all. Drives the REAL running web app in a browser (chrome-devtools
  MCP) through written test charters, one per feature area, and produces a
  structured findings report under beta-reports/. Two hard guarantees: test
  agents never modify code, and all data they create is throwaway and clearly
  labeled (beta-*@test.local). Single-area runs execute inline; the full sweep
  fans out sequential Explore agents via the Workflow tool.
---

# Agentic beta testing

A repeatable harness for testing every user-facing feature of the app the way
a real user would: in a browser, against `http://localhost:3000`, following
exact written charters, reporting back without touching the code.

Charters live in `.claude/skills/beta-test/charters/`. Each is a complete,
self-contained test script for one feature area. `00-template.md` defines the
format. The areas:

| Area id | Charter | Covers |
|---|---|---|
| `landing` | `01-landing.md` | Landing, waitlist + contact form, legal pages |
| `auth` | `02-auth.md` | Register, magic link, password, 2FA, sign-out |
| `marketplace` | `03-marketplace.md` | Marketplace, leaderboard, watchlist |
| `trader-profile` | `04-trader-profile.md` | /t/[slug], /verify, stress, compare |
| `investor` | `05-investor.md` | Investor onboarding, express interest |
| `trader-onboarding` | `06-trader-onboarding.md` | Trader onboarding (Alpaca mock) |
| `mirror` | `07-mirror.md` | Mirror dashboard |
| `paper` | `08-paper.md` | Paper desk + investor paper mirror |
| `admin` | `09-admin.md` | Admin queue, waitlist view, messages inbox |
| `cross-cutting` | `10-cross-cutting.md` | Console errors, links, responsive, DEMO banners |

`/beta-test <area>` matches the area id (or any unambiguous prefix).
`/beta-test all` runs every charter in numbered order. Order matters once:
`trader-onboarding` (06) runs before `admin` (09) so the admin charter has a
beta-created pending trader to approve.

## Preflight (always, before any charter)

1. Postgres: `docker compose -f infra/docker-compose.yml up -d`.
2. Web: if `http://localhost:3000` does not respond, start `pnpm dev:web` in
   the background.
3. Engine: must be reachable at whatever `ENGINE_URL` in the root `.env` says
   (currently `http://localhost:8765`). `pnpm dev:engine` reads `ENGINE_PORT`
   from the root `.env` and binds correctly. If starting uvicorn by hand, pass
   the port explicitly and bind `127.0.0.1`, not `localhost` (Windows IPv6
   resolution trap).
4. **The single gate:** `GET http://localhost:3000/api/healthz` must return
   `ok: true` with `checks.db.ok` AND `checks.engine.ok` both true (the route
   returns 503 otherwise). If `checks.engine.ok` is false, engine-backed pages
   render their error branches ("Simulation failed", "Comparison unavailable",
   blank verify/mirror panels). Those are connectivity symptoms, not product
   bugs: fix the preflight, do not file findings.
5. Seed: if `/marketplace` shows no traders, run `pnpm seed:trader`
   (NEVER `--rebuild` — it wipes and regenerates).
6. Create the run directory: `beta-reports/<YYYY-MM-DD-HHmm>-<scope>/`
   (gitignored). The orchestrator creates it; agents only save screenshots
   into it.

## Hard rules

Include this block VERBATIM in every test agent's prompt, and obey it
yourself when running a charter inline:

```
HARD RULES — you are a beta tester, not a developer:
- NEVER edit, create, or delete repository files. You report; you do not fix.
- NEVER run state-changing shell commands. Forbidden outright: docker ... down,
  pnpm db:push, prisma migrate, pnpm seed:trader --rebuild, any git command
  that mutates state, deleting or renaming anything.
- Create runtime data ONLY through the browser UI, with throwaway identities:
  emails beta-<area>-<n>@test.local, any display/profile names prefixed
  "BETA TEST". Never use a real-looking email. If an email already exists
  from a prior run (registration rejects it), increment <n> and continue.
- Dev magic links: in dev the register and magic-link responses include a
  devLink that the sign-in UI renders as a clickable verification link. Use
  it. If no devLink appears, mark the step blocked; do not try to read email.
- Passwords must be 12-128 chars; use the pattern BetaTest!<area>-2026.
- Admin access (admin charter only): the email in ADMIN_EMAIL in .env
  (admin@tim.local) auto-promotes to admin on sign-in. Only act on rows the
  beta tests created (emails matching beta-*@test.local). NEVER approve,
  reject, or delete anything else.
- Rate limits are real (subscribe: 5/min/IP; auth routes similar). If you get
  a 429, wait 60 seconds and retry once. Only file a rate-limit bug if it
  trips at human-plausible speed.
- FORMS: interact ONLY through the chrome-devtools fill / fill_form / click
  tools (they dispatch real input events). NEVER set input values or click
  buttons via evaluate_script DOM manipulation: the app's React controlled
  inputs ignore raw .value writes, so state stays empty, submit buttons stay
  disabled, and you will file false "form is broken" bugs (this exactly
  happened in the 2026-06-10 sweep: three false positives, one charter
  fully blocked). evaluate_script is fine for READING state or calling
  fetch() to verify an API directly; never for writing into forms.
- Screenshots: take_screenshot with filePath under the run directory you were
  given. That is the only file output you produce.
- If the page state diverges from the charter (element missing, different
  copy), record it as a finding with a snapshot excerpt as evidence and move
  to the next step; do not improvise multi-step workarounds.
```

## Mode 1: single area (`/beta-test <area>`)

Run the charter yourself, inline, in the main conversation:

1. Preflight (above).
2. Read the charter file end to end before touching the browser.
3. Load the chrome-devtools MCP tools (ToolSearch `"+chrome-devtools"` if not
   already loaded). Execute every numbered step: `navigate_page`,
   `take_snapshot` to assert the Expect lines, `click`/`fill`/`fill_form` to
   interact, `list_console_messages` and `list_network_requests` at the
   points the charter says to record.
4. Collect findings in the report structure below, then write
   `beta-reports/<stamp>-<area>/report.md`.

## Mode 2: full sweep (`/beta-test all`)

Uses the Workflow tool (this skill is your authorization to call it). Agents
run STRICTLY SEQUENTIALLY — the chrome-devtools browser has one shared
selected page, so parallel agents would race on it.

IMPORTANT (verified 2026-06-10): inline the run parameters (report dir,
charter list, hard-rules block) as `const` values directly in the script.
Do NOT rely on the Workflow `args` global — it arrived undefined in a
dynamic workflow run and the script crashed on `args.charters`. The
orchestrator composes the script per run anyway, so interpolating the
computed timestamp and charter list into the script text is the reliable
path. (Workflow scripts cannot call `Date.now()`; compute the stamp before
composing the script.)

Script shape (adjust the hard-rules interpolation, keep the structure):

```js
export const meta = {
  name: 'beta-test-sweep',
  description: 'Sequential browser beta-test of every feature charter',
  phases: [{ title: 'Test' }],
}

// Inlined by the orchestrator at launch time:
const REPORT_DIR = 'beta-reports/<YYYY-MM-DD-HHmm>-all'
const CHARTERS = ['01-landing', '02-auth', '03-marketplace', '04-trader-profile',
  '05-investor', '06-trader-onboarding', '07-mirror', '08-paper',
  '09-admin', '10-cross-cutting']
const HARD_RULES = `<the verbatim hard-rules block from this skill>`

const FINDINGS_SCHEMA = {
  type: 'object',
  required: ['area', 'checks', 'bugs'],
  properties: {
    area: { type: 'string' },
    checks: {
      type: 'array',
      items: {
        type: 'object',
        required: ['step', 'status'],
        properties: {
          step: { type: 'string' },
          status: { type: 'string', enum: ['pass', 'fail', 'blocked'] },
          detail: { type: 'string' },
        },
      },
    },
    bugs: {
      type: 'array',
      items: {
        type: 'object',
        required: ['severity', 'title', 'repro'],
        properties: {
          severity: { type: 'string', enum: ['critical', 'major', 'minor'] },
          title: { type: 'string' },
          repro: { type: 'string' },
          evidence: { type: 'string' },
        },
      },
    },
    ux_notes: { type: 'array', items: { type: 'string' } },
    console_errors: { type: 'array', items: { type: 'string' } },
    handoff_notes: { type: 'array', items: { type: 'string' } },
  },
}

const results = []
const handoff = []
for (const charter of CHARTERS) {
  // Sequential on purpose: one shared browser page.
  const r = await agent(
    `You are a beta tester for the Sisul web app (repo at the current working
directory). First use ToolSearch with query "+chrome-devtools" to load the
browser tools. Then Read .claude/skills/beta-test/charters/${charter}.md and
execute every numbered step against http://localhost:3000.

${HARD_RULES}

Context from earlier charters in this sweep (account names, trader slugs
created so far): ${handoff.length ? handoff.join(' | ') : 'none yet'}

Save screenshots under ${REPORT_DIR}/ using descriptive names prefixed
with "${charter}-". In your findings, put anything later charters need
(created account emails, new trader slugs) in handoff_notes. Your final
output is ONLY the findings object.`,
    { label: charter, phase: 'Test', agentType: 'Explore', schema: FINDINGS_SCHEMA },
  )
  results.push(r)
  if (r && r.handoff_notes) handoff.push(...r.handoff_notes)
  log(`${charter}: ${r ? r.checks.filter(c => c.status === 'pass').length + '/' + r.checks.length + ' pass, ' + r.bugs.length + ' bugs' : 'agent failed'}`)
}
return results
```

Also include in the hard-rules block: "The browser may start signed in from
a previous charter. Begin by signing out if a session exists (the header
shows a Sign out button), and sign out again when you finish."

`agentType: 'Explore'` is load-bearing: Explore agents have no Edit/Write
tools, which is the hard guarantee that testers cannot modify code.

## Reporting

The orchestrator (which does have Write) synthesizes
`beta-reports/<stamp>-<scope>/report.md`:

1. **Environment**: date, git SHA (`git rev-parse --short HEAD`), web/engine
   ports, healthz output, whether demo seed data was present.
2. **Summary table**: one row per area — pass / fail / blocked counts.
3. **Bugs** sorted by severity, each with title, repro steps, and relative
   links to screenshot evidence.
4. **UX notes** grouped by area.
5. **Console errors**, deduplicated, error level only (dev-mode HMR and
   devtools noise is excluded by the charters already).

Be honest in the summary: a `blocked` step is reported as blocked with the
reason, never silently dropped or upgraded to pass.

## Cleanup expectations

Test data (beta-* users, waitlist rows, contact messages, paper fills) is
left in the local dev DB on purpose — it is throwaway by construction and
visible as such (`beta-*@test.local`, "BETA TEST" prefixes). Do not try to
delete it; do not run db resets. If the user wants a pristine DB they can
re-run `pnpm setup` themselves.
