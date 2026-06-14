---
name: fable
description: >-
  Use when the user runs /fable, asks to "orchestrate" the repo, or wants a
  multi-lens review or build driven across several Opus instances. A clone of
  the (banned) Fable model's behavior built on Claude Code primitives: an Opus
  orchestrator reads .claude/fable/config.json, loads the enabled "weight"
  lenses (security, engineering, compliance, design), spawns one fresh
  short-lived instance per lens via the Workflow tool, and threads shared
  context through .claude/fable/handoff.md. Default mode is read-only review;
  execute mode (read-write) is opt-in. Portable to other repos.
---

# Fable — lean multi-agent orchestrator

`/fable [review|execute] <task>` runs the task through several specialized Opus
instances at once and keeps a small shared memory across sessions. The design is
three parts: **handoff + session cycling + orchestrator**. Everything is driven
by `.claude/fable/config.json` so the user can retune it without touching this
skill.

**The anti-bloat contract (do not violate):**
- Each instance is a FRESH, short-lived subagent. It loads ONLY its one weight
  file + a compact handoff digest + the task + its scoped slice. It never
  inherits your transcript, the other instances' transcripts, or the whole repo.
- `agent()` returns only the bounded structured value, so you (the orchestrator)
  accumulate digests, not raw work.
- `handoff.md` is a small pruned digest, never a transcript log. You are its sole
  writer.

You (the session running this skill) are **the orchestrator**. Run on the model
in `config.orchestrator` (currently `opus`).

## Step 1 — Load configuration and memory

1. Read `.claude/fable/config.json`. If missing or unparseable, use these baked
   defaults and note it to the user: `orchestrator/defaultModel = "opus"`,
   `defaultMode = "review"`, all four weights `on`, `maxConcurrent = 4`,
   `handoffMaxEntries = 12`, `scope = ["apps/web/**","apps/engine/**",
   "packages/**","docs/**"]`. A half-edited config must never hard-fail; fall
   back per-field.
2. Read `.claude/fable/handoff.md`. Take the **Standing context** plus the most
   recent few log entries and compress them into a short digest string (a few
   lines) to hand to instances. Do NOT pass the whole file.
3. Determine which weights are enabled (`on: true`) under
   `.claude/fable/weights/`. Each instance READS its own weight file at runtime
   (the path is inlined into its prompt), so you do NOT inject the text — this
   keeps the script small and avoids escaping the backticks the weight files
   contain. Read them yourself only if you want to pre-screen scope.
4. Resolve mode: the explicit `review`/`execute` arg wins, else
   `config.defaultMode`. Resolve each weight's model TIER: `weight.model` if set,
   else `config.defaultModel`. Tier strings map to the harness set
   `opus | sonnet | haiku | fable`. **`fable` is banned** — if any resolved tier
   is `fable`, substitute `opus` and warn the user. Resolve scope from
   `config.scope`.
5. Enforce `effort` and `modelVersions` (see "## Model version & effort" below —
   these are SESSION-GLOBAL, not per-subagent). Read `.claude/settings.json` and
   `~/.claude/settings.json`. Compare: (a) `settings.effortLevel` vs
   `config.effort`; (b) each `settings.env.ANTHROPIC_DEFAULT_<TIER>_MODEL` vs
   `config.modelVersions[tier]`. If a value is missing or differs, tell the user
   the ONE concrete action to align it (a `/effort` / `/model` command, or the
   exact `.claude/settings.json` edit) before/at the start of the run, and state
   plainly that you cannot set these from inside the run. Do not fabricate a match
   you did not verify.

## Step 2 — Run ONE Workflow (this skill authorizes the Workflow tool)

Compose the script per run and **inline the parameters as `const` values** —
the Workflow `args` global arrives `undefined` in dynamic runs (verified in the
beta-test sweep), so interpolate the task, mode, scope, the per-weight
`{ name, text, model }` records, and the handoff digest directly into the script
text. Workflow scripts cannot call `Date.now()`; compute any timestamp yourself
before composing the script and pass it in.

**Review mode** (read-only, parallel) — the safe default. Each enabled weight
runs as an `Explore` agent (no Edit/Write — the hard guarantee it cannot modify
code), all concurrently:

```js
export const meta = {
  name: 'fable-review',
  description: 'Multi-lens read-only review across enabled weights',
  phases: [{ title: 'Review' }],
}

// Inlined by the orchestrator at launch:
const TASK = `<the user's task>`
const SCOPE = ['apps/web/**', 'apps/engine/**', 'packages/**', 'docs/**']
const HANDOFF = `<compact standing-context digest, or 'none yet'>`
const WEIGHTS = [
  { name: 'security',    model: 'opus' },
  { name: 'engineering', model: 'opus' },
  { name: 'compliance',  model: 'opus' },
  { name: 'design',      model: 'opus' },
] // only the enabled ones; each model resolved from config

const FINDINGS_SCHEMA = {
  type: 'object',
  required: ['weight', 'summary', 'findings', 'handoffEntry'],
  properties: {
    weight: { type: 'string' },
    summary: { type: 'string' },
    findings: {
      type: 'array',
      items: {
        type: 'object',
        required: ['severity', 'title', 'recommendation'],
        properties: {
          severity: { type: 'string', enum: ['critical', 'major', 'minor', 'nit'] },
          title: { type: 'string' },
          file: { type: 'string' },
          recommendation: { type: 'string' },
        },
      },
    },
    handoffEntry: { type: 'string' },
    openQuestions: { type: 'array', items: { type: 'string' } },
  },
}

const results = await parallel(WEIGHTS.map((w) => () =>
  agent(
    `You are one specialized lens in a multi-agent review of the repo at the
current working directory. Your lens is "${w.name}". FIRST Read
.claude/fable/weights/${w.name}.md and adopt it as your operating instructions.
Then review against the task. Read only the files your scope and task require;
you are read-only and must not edit anything.

TASK: ${TASK}
SCOPE (globs you may read within): ${SCOPE.join(', ')}
SHARED CONTEXT from prior runs: ${HANDOFF}

Return ONLY the findings object. Cap findings to the highest-leverage items; do
not pad. Keep handoffEntry to at most 5 durable lines.`,
    { label: w.name, phase: 'Review', model: w.model, agentType: 'Explore', schema: FINDINGS_SCHEMA },
  )
))
return results
```

`maxConcurrent` from config caps fan-out; the Workflow runtime already caps
concurrency, but if `config.maxConcurrent` is lower, batch accordingly.

**Execute mode** (read-write, sequential) — opt-in. Instances run one at a time
on the shared working tree so edits compose, and each later instance sees the
earlier instances' handoff entries. Drop `agentType: 'Explore'` (the default
workflow agent has Edit/Write), keep the same schema, and loop instead of
`parallel`:

```js
const results = []
const threaded = [] // handoff entries produced so far, this run
for (const w of WEIGHTS) {
  const r = await agent(
    `You are the "${w.name}" lens with edit access, working on the repo at the
current working directory. FIRST Read .claude/fable/weights/${w.name}.md and
adopt it as your operating instructions. Then make the changes the task calls for
that fall under your lens. Stay within scope. Do NOT touch the hash chain. Keep
changes minimal and consistent with surrounding code.

TASK: ${TASK}
SHARED CONTEXT from prior runs: ${HANDOFF}
WORK ALREADY DONE THIS RUN by earlier lenses: ${threaded.length ? threaded.join(' || ') : 'none yet'}

Return ONLY the findings object describing what you changed (findings = the
edits/decisions) and a handoffEntry. Keep it bounded.`,
    { label: w.name, phase: 'Execute', model: w.model, schema: FINDINGS_SCHEMA },
  )
  results.push(r)
  if (r && r.handoffEntry) threaded.push(`${w.name}: ${r.handoffEntry}`)
}
return results
```

Note for execute mode: sequential-shared keeps edits composable. Only reach for
`isolation: 'worktree'` on an agent if you deliberately want independent parallel
edits that you will review and merge yourself — that is the exception, not the
default.

## Step 3 — Write the handoff (you are the sole writer)

After the Workflow returns, append to `.claude/fable/handoff.md`:

1. Stamp a run id and timestamp (you compute these; scripts can't).
2. Under `## Log`, prepend one bounded entry per weight result, using the format
   in the file's comment (stamp · runId · mode · weight; summary; findings
   capped; pointers; open). Skip `null` results (a skipped/failed agent).
3. Prune `## Log` to `config.handoffMaxEntries` newest entries.
4. Refresh `## Standing context` to a few durable bullets that future runs need
   (recurring issues, decisions, anything still open). Keep it brief — this is
   the memory, not a changelog. If it is growing without bound, you are doing it
   wrong; compress.

## Step 4 — Synthesize for the user

Give one prioritized summary: critical findings first, then majors, grouped or
de-duplicated across lenses where they overlap, each with file and concrete fix.
Surface any compliance `critical` ("must not ship") prominently. In execute mode,
also summarize the diff (what each lens changed) and suggest running
`pnpm lint && pnpm typecheck && pnpm test`. Be honest: report skipped/failed
agents as such, never silently drop them.

## Config

`.claude/fable/config.json` is the control panel. Fields:

- `orchestrator` — model for this orchestrating session. `"opus"`.
- `defaultModel` — model for any weight whose `model` is `null`.
- `defaultMode` — `"review"` (read-only) or `"execute"` (read-write) when no mode
  arg is given.
- `effort` — declared reasoning effort for the whole run (`low|medium|high|xhigh|
  max`). SESSION-GLOBAL: the orchestrator and every lens share it (see below).
- `modelVersions` — map of tier alias to the exact version it should resolve to,
  e.g. `{ "opus": "claude-opus-4-8" }`. Pins which decimal each tier means for the
  orchestrator and all lenses (see below).
- `weights.<name>` — `{ "on": bool, "model": string|null }`. Toggle a lens with
  `on`; override its model TIER with `model` (else inherits `defaultModel`).
- `maxConcurrent` — review-mode fan-out cap.
- `handoffMaxEntries` — how many log entries `handoff.md` keeps. Small on purpose.
- `scope` — glob array the instances are told to read within.

Allowed model tier values: `opus | sonnet | haiku | fable`. **`fable` is banned in
this environment; use `opus`.** That ban is the whole reason this clone exists.
Add a new lens by dropping a `weights/<name>.md` file (same four sections) and
adding a `weights.<name>` entry to the config.

## Model version & effort (what is and isn't enforceable)

Claude Code lets you set the model TIER per subagent, but NOT the version decimal
or the effort level per subagent. Those two are session-global — subagents
inherit them from the orchestrator session. So `config.effort` and
`config.modelVersions` are the DECLARED source of truth, and the orchestrator's
job (Step 1.5) is to confirm the session is actually set that way and, if not,
hand the user the one lever that fixes it. Truth table:

| Knob | Orchestrator session | Per-lens subagent |
|---|---|---|
| Tier (opus/sonnet/haiku) | yes — `/model`, settings `model` | **yes** — `weights.<name>.model` -> `agent({model})` |
| Version (4.8/4.7/4.6) | yes — `/model claude-opus-4-7`, settings `model` | no per-lens; pinned per-TIER for everyone via env var |
| Effort (xhigh/high/...) | yes — `/effort`, settings `effortLevel` | no per-lens; inherits the session effort |

How to actually enforce the declared values:

- **Effort (`config.effort`).** Set it for the run with `/effort <level>` (or
  `CLAUDE_CODE_EFFORT_LEVEL`, or `effortLevel` in `.claude/settings.json`; note
  `max` is session-only and not allowed in settings files). Every lens then runs
  at that effort. There is no way to give one lens a different effort today
  (open feature request) — if a user asks for per-lens effort, say so plainly.
- **Version (`config.modelVersions`).** To pin what a tier alias resolves to for
  BOTH the orchestrator and the lenses, set the env var
  `ANTHROPIC_DEFAULT_OPUS_MODEL` / `ANTHROPIC_DEFAULT_SONNET_MODEL` /
  `ANTHROPIC_DEFAULT_HAIKU_MODEL` (best placed in `.claude/settings.json` under
  `"env"`). For the orchestrator alone you can also `/model <versioned-id>`.
  Because pinning is per-tier, the only way to run two lenses on two different
  versions is to put them on two different tiers.

The orchestrator must not pretend it changed effort or version mid-run — it
can't. It reads the settings, reports the gap, and tells the user the exact
command or `settings.json` edit. If the user wants, the orchestrator may make
that `.claude/settings.json` edit for them, but it changes those settings for the
whole project, not just fable, so confirm first.

## Porting to another repo

1. Copy `.claude/fable/` and `.claude/skills/fable/` into the target repo.
2. In each `weights/*.md`, replace the fenced **"Repo-specific"** block with that
   repo's invariants; leave the generic Mandate / checklist / Output contract.
3. Edit `config.json` `scope` to the target repo's layout and toggle `weights.*`
   `on` for the lenses that apply.
4. `handoff.md` starts empty and is gitignored; it fills on first run.

The Mandate, generic checklists, output contract, handoff protocol, and this
orchestration logic are all repo-agnostic — only the repo-specific weight blocks
and `scope` change.
