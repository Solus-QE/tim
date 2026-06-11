# tim — Supervision layer (specification — unscheduled)

Last updated: 2026-06-10.

> Status: **specification only. Nothing here is built. Do not start without
> an explicit trigger (see "Decision criteria" below).** This document is the
> durable spec for the agentic supervision layer discussed for the YC
> narrative: continuous, mostly-deterministic surveillance of trader conduct,
> with LLM-drafted audit memos and human-decided outcomes. It is the
> compliance-side answer to "how does one RIA umbrella supervise hundreds of
> sub-advisors," and it is deliberately NOT an investor-facing AI.

## Why this exists

The reason the sub-advisor-under-RIA-umbrella model has never scaled to
"any talented individual trader" is supervision cost. An RIA is legally
responsible for its sub-advisors' conduct (Advisers Act compliance program
rule 206(4)-7, books-and-records rule 204-2, marketing rule 206(4)-1).
Supervising a human advisor means reviewing communications and judgment
calls — irreducibly manual, so compliance headcount scales linearly with
advisor count.

Our traders are algorithms. Their entire conduct surface is machine-readable:
orders, fills, timestamps, position sizes, the hash chain. An algo trader's
conduct *is* data, which means supervision can be automated to a degree that
is structurally impossible for human-advisor platforms. That automation is
what makes hundreds of sub-advisors under one RIA economically viable at
performance-fee-only economics.

This also completes the "why now" argument in `docs/yc-pitch.md` (slide 4):
crypto anchoring, brokerage APIs, accreditation APIs — and LLM agents that
draft evidence-cited compliance review at near-zero marginal cost. All four
are post-2020 unlocks. It additionally makes an existing pitch sentence
honest: the pitch already claims "AI for fraud detection and anomaly scoring
on trader behavior," which today is aspiration.

## Non-goals (hard boundaries)

- **Never investor steering.** No detector, score, or memo is ever used to
  match, rank, or recommend traders to investors. Same regulatory third rail
  as the AI matchmaker (roadmap: "Why this isn't applied to investor
  matching"). Supervision watches traders to protect investors; it never
  tells investors what to do.
- **Never auto-enforcement.** Agents draft; humans decide. No detector or
  memo can suspend, de-list, or restrict a trader. Every disposition is a
  human action through the admin surface, recorded in `admin_audit`.
- **Never writes to the hash chain.** Read-only, like the Stress Lab. The
  chain is evidence; supervision cites it, never touches it.
- **Not a standalone product.** "Supervision-as-a-service for other
  platforms" would discard the data moat and the regulatory moat and leave
  prompts. Same pivot-risk discipline as the Stress Lab ("tim is and remains
  a marketplace").
- **No surveillance of investors.** Only trader conduct on the platform is
  in scope.

## Design principles

1. **Pyramid of cost.** Plain code detects (free, always-on), statistics
   score (cheap, scheduled), LLMs only explain (rare, triggered, cached).
   Cost scales with suspicious behavior, not with platform size or trading
   volume. A clean trader generates zero LLM spend, ever.
2. **Deterministic core.** Every detector below the memo layer is a pure
   function over (chain, fills, profile) → signals. Same inputs, same
   signals. This is what makes findings auditable and the cache content-key
   idiom (`stress_reports` precedent) reusable.
3. **Evidence-grade output.** Every signal and memo cites immutable inputs:
   chain entry hashes, `paper_fills` ids, snapshot ids. When a regulator
   asks "show me your supervision program," the export is memos plus chain
   proofs — cryptographically grounded books-and-records.
4. **Advisory-only, transparent to the trader.** Signals are inputs to human
   review, framed as a conduct record, not an accusation list (same lesson
   as the adversarial-resilience framing). The trader can see signals about
   themselves. A public "supervised since" badge is opt-in and post-counsel.
5. **Calibrate on synthetic, run on real.** Demo seeds and paper desks are
   the calibration corpus pre-license; the same detectors run unchanged on
   imported real broker history (Alpaca import path) and, post-license, on
   Broker API SMA data (`docs/transition-to-live.md` seams).

## Architecture

Three layers, mirroring the Stress Lab module shape:

```
chain + paper ledger + profile ──detectors──► SupervisionSignal rows (deterministic)
        SupervisionSignal rows ──memo agent──► SupervisionMemo (LLM, cached, rare)
              SupervisionMemo ──admin queue──► human disposition ──► admin_audit
```

Engine module: `apps/engine/engine/supervision/` (sibling of `stress/`):

| File | Purpose |
|---|---|
| `detectors.py` | Detector registry + the deterministic/statistical detectors. Each detector: `run(inputs) -> list[SignalDraft]`, pure, versioned. |
| `signals.py` | Signal schema, severity ladder, content-keying (dedup), persistence helper shaped like `_get_or_run_report`. |
| `memo.py` | LLM memo drafter (S2+). Bundles open signals + trader context, drafts a severity-ranked memo citing evidence. Cached per content key. Model-agnostic. |

Web owns the admin surfaces and dispositions; engine owns detector compute
and persists signal/memo rows through its own secret-gated endpoints (the
`stress_reports` precedent for engine-persisted derived data). All money and
quantity math in `Decimal`, as everywhere.

## Detector catalog

Severity ladder: `info` < `notice` < `review` < `urgent`. Only `review`+
triggers memo drafting. Every detector carries a `detector_version`; bumping
the version re-baselines that detector's signals (content keys change).

### D1 — Mirror proportionality auditor (deterministic, S1)

The invariant the whole product promises: every mirror fill equals the desk
fill scaled by the account ratio, at the same price, same side, same symbol;
no mirror fill without an `originFillId`; no missing mirror fill for an
account active at fill time. Inputs: `paper_fills`, `paper_accounts` (and
post-license, Broker API allocation records through the same interface).
Decimal-exact comparison — no tolerance. Any violation is `urgent`:
pre-license it means a software bug in the paper sim (the detector doubles
as a continuous integration check of `lib/paper-mirror.ts` and
`engine/paper/sim.py`); post-license it means execution failure or
misconduct.

### D2 — Chain integrity and continuity (deterministic, S1)

Scheduled, recorded version of what `/verify/[slug]` does on demand, plus
continuity checks the verify page does not make: gaps between import
windows, out-of-order timestamps, re-imports that drop previously-imported
trades, anchor staleness (`verification_anchors`). Read-only over the chain.
Chain verification failure is `urgent`; continuity anomalies are `review`.

### D3 — Style drift (statistical, S2)

Reuses `engine/stress/dna.py`. Derive StrategyDNA over a trailing window and
diff it against the DNA at verification time (`strategy_dnas` is already
chain-root-keyed): instrument mix, sizing distribution, hold-period
distribution, activity cadence. Emit a 0–100 drift score with the
contributing components. Thresholds calibrated on demo seeds (each demo
persona should score near 0 against itself; cross-persona diffs should score
high — that is the smell test). Ladder: score bands map to `info` /
`notice` / `review`. The investor-facing promise this protects: the strategy
you allocated to is the strategy still running.

### D4 — Risk-limit adherence (deterministic, S2; needs schema)

Traders disclose limits at onboarding (new `TraderProfile` columns: max
drawdown, max single-position concentration, max gross leverage — schema
work via the change-db-schema skill, Prisma and SQLAlchemy in the same
commit). Detector derives positions/exposure from the paper ledger
(`apps/web/src/lib/paper.ts` math, engine-side equivalent) or imported
history and compares. Breach is `review`; repeated breach is `urgent`.

### D5 — Fee-date gaming (statistical, S3 mainly; calibrate in S2)

High-watermark fee crystallization creates a known incentive: paint
performance into the mark, sag after. Detector looks for return and
mark-quality clustering around crystallization boundaries and monthly
`performance_snapshots`. Mostly meaningful post-license when fees are real;
built and calibrated earlier on paper desks so it is credible in demos.

### D6 — Cross-account timing / front-running (deterministic + statistical, S3)

Post-license: ordering and price relationship between the trader's personal
account fills and the mirrored SMA fills (the worst-case scenario named in
the YC pitch Q&A). Requires a personal-account data feed that does not exist
yet (open question below). Pre-license the desk→mirror path is
engine-controlled and trivially clean; the spec exists so the seam is
planned, not improvised.

### D7 — Marketing-claims checker (LLM, S2)

The genuinely LLM-shaped detector: read the trader's free-text surfaces
(display name, bio, strategy description) against their verified record
(snapshots, chain-derived metrics) and flag promissory language
("guaranteed", "consistent X% monthly"), claims contradicted by the record,
and unverifiable performance claims — marketing-rule-shaped review. Runs
only when profile text or chain root changes; cached per
`(text_hash, chain_root, prompt_version)`. Output is a signal like any
other; the human decides whether the language actually crosses a line.

## Signal and memo model

Data model additions (Prisma source of truth, mirrored in SQLAlchemy in the
same commit — change-db-schema skill):

```
model SupervisionSignal {           @@map("supervision_signals")
  id, traderId → trader_profiles
  detectorId, detectorVersion
  severity        // info | notice | review | urgent
  status          // open | acknowledged | dismissed | escalated
  summary         // one human-readable sentence
  evidenceJson    // JSONB: chain entry hashes, paper_fills ids, metrics
  inputsHash      // content key: dedup + idempotent re-scans
  chainRootAtRun
  decidedBy?, decidedAt?, dispositionNote?
  createdAt
  @@unique([traderId, detectorId, inputsHash])
}

model SupervisionMemo {             @@map("supervision_memos")
  id, traderId → trader_profiles
  signalIds       // the open signals bundled into this memo
  bodyMd          // the drafted memo, citations inline
  contentKey      // hash(signal set + prompt_version + model) — cache key
  model, promptVersion
  status          // draft | reviewed
  createdAt
}
```

Signals are append-only except for disposition fields. Dedup is the
`inputsHash` unique constraint: re-running a scan over unchanged inputs is a
no-op, same idiom as `stress_reports` content keys. Disposition outcomes
(especially `dismissed` = false positive) are the calibration feedback loop
for detector thresholds.

## Engine route surface (planned)

| Endpoint | Guard | Purpose |
|---|---|---|
| `POST /supervision/scan` | `ENGINE_SHARED_SECRET` | Run detectors (all or named) for one trader; persist new signals; idempotent via content keys. Body: `{trader_slug, detectors?}`. |
| `POST /supervision/memo` | `ENGINE_SHARED_SECRET` | Draft (or return cached) memo bundling the trader's open `review`+ signals. S2+. |
| `GET /supervision/detectors` | rate-limited public read | Registry listing (id, version, description) for the admin UI. |

Both mutating endpoints follow the add-engine-route skill rules. Scan
triggers, web-side: an admin "Run conduct scan" button on the trader detail
page first (S1); a scheduled sweep and an on-chain-append hook later. No
public scan endpoint — supervision compute is not investor-triggerable.

## Web surfaces (planned)

- `/admin/traders/[id]` gains a **Conduct** section: open signals grouped by
  severity, scan button, memo view, disposition actions (acknowledge /
  dismiss as false positive / escalate). Every disposition writes
  `admin_audit` via the existing add-api-route guard order.
- `/admin/supervision` (S2): cross-trader queue of open `review`+ signals
  and draft memos, severity-sorted — the compliance officer's inbox.
- Trader dashboard (S2): a read-only view of signals concerning the trader.
  Transparency is deliberate: the conduct record is theirs to see.
- Public badge (S3, post-counsel, opt-in): "Supervised since <date>" on
  `/t/[slug]`. Never the signal detail; never investor-facing scores.

## Cost model

Layers 1–2 (all detectors except D7) are plain compute: well under a second
per trader per scan, no external calls, effectively free at any plausible
scale. LLM usage is bounded by construction:

- Memos: drafted only when `review`+ signals exist, cached per content key.
  A memo is a few pages of structured input and 1–2 pages out — roughly
  $0.05–$1.00 per memo on current frontier pricing. At 500 traders with a
  5%/month flag rate that is ~25 memos ≈ low tens of dollars per month.
  The thing it substitutes for costs more per hour.
- D7 marketing checks: only on profile-text or chain-root change, cached.
- Model tiering: a mid-tier model drafts from pre-computed signals; deep
  reasoning models are reserved for explicitly-requested escalations.
- The expensive failure mode — an agent reasoning over raw trades in real
  time — is the design this architecture exists to avoid.

## Regulatory posture and language discipline

- Pre-license there is no advisory relationship, so this is product
  infrastructure and demo material, not a legal compliance program. The
  post-license framing (206(4)-7 program, 204-2 records, marketing-rule
  review) must be written with counsel before any user-facing or
  application-facing claim.
- **Calibrated language only**: "automated surveillance assisting human
  review." Never "we catch everything" / "AI compliance" — over-claiming a
  supervision program creates its own liability the first time something
  slips through.
- Counsel review gates: the public badge, any investor-visible artifact,
  and any use of the word "supervision" in legal/marketing copy.

## Phasing

| Phase | Contents | Trigger state |
|---|---|---|
| **S0** | This spec. A one-slide mention in the YC pitch ("agentic supervision makes the umbrella scale", specced). | Done when this doc merges. |
| **S1** | Deterministic core: D1 + D2, `supervision_signals` table, scan endpoint, Conduct section on the admin trader page. LLM-free. Optionally one seeded misbehaving demo trader (clearly `is_demo_seed`, DEMO-bannered) so a demo can show detection live. | Explicit user go-ahead. |
| **S2** | Statistical + memo: D3, D4 (with the disclosed-limits schema), D5 calibration, D7, memo drafter + `supervision_memos`, `/admin/supervision` queue, trader-visible signals, disposition feedback loop. | After S1 holds up on real imported history. |
| **S3** | Post-license seams: Broker API allocation audit through D1's interface, D6 personal-account feed, regulator-facing export (memos + chain proofs), opt-in public badge. | License + counsel. |

## Decision criteria — when to actually start S1

Trigger any one:

1. A YC interview is scheduled (a live detection demo materially helps).
2. The first real trader imports real broker history via the Alpaca path.
3. An RIA umbrella partner conversation asks for supervision program detail.
4. Counsel engagement begins (the program design needs their input anyway).

Until then, the spec sits here. Phase 4 (traders, investors, LOIs) outranks
this build at all times — a defensible spec is most of the interview value
at a fraction of the cost.

## Risks and mitigations

| Risk | Mitigation |
|---|---|
| False positives erode trader trust. | Advisory-only forever; calibrate on demo seeds + paper desks before real traders; dismissals feed threshold tuning; trader sees their own signals. |
| Over-claiming creates liability. | Language discipline above; counsel gate on every external-facing artifact. |
| LLM cost blowout. | Pyramid design: LLM only explains, never detects; content-keyed caching; tiered models; clean traders cost zero. |
| The feature becomes the company's identity. | Same rule as the Stress Lab: tim is a marketplace, supervision is a feature. Never sold standalone. |
| Demo data contaminates real conduct statistics. | Demo seeds (`is_demo_seed`) are calibration and demo corpus only, excluded from any cross-trader baseline; DEMO banner on any demo-derived signal view. |
| Pre-license it only supervises paper/demo activity. | True; counter is that detectors run unchanged on imported real broker history, and the live-data seams are the documented `docs/transition-to-live.md` ones. |
| Chain sanctity. | Read-only by construction; detectors take chain data as input and cite hashes; no write path exists in the module. |

## What success looks like

- Every active trader has a conduct record derivable on demand, with every
  claim citing immutable evidence.
- Zero LLM spend on clean traders; total LLM spend visibly bounded.
- Demo: a scan of the seeded misbehaving demo trader produces D1/D3 signals
  and a drafted memo in the admin queue within seconds, live, labeled DEMO.
- The YC answers to "what's the AI angle," "how do you supervise hundreds of
  sub-advisors," and "what's the worst-case investor outcome" all resolve to
  this one coherent story.

## Open questions (defer until S1 trigger)

- Post-license source for personal-account data for D6: brokerage account
  linking, attestation + spot-audit, or contractual data access as a
  sub-advisor term.
- Whether any aggregate conduct artifact is ever investor-visible (badge
  beyond "supervised since"), and what counsel requires for that.
- Whether scans cover `draft` traders or only approved ones (leaning: all
  traders with any chain or paper activity — calibration data is valuable
  and the cost is ~zero).
- Memo model choice and prompt-versioning policy (re-baseline cadence).
- Signal retention policy (books-and-records rules will dictate
  post-license; pre-license keep everything).
