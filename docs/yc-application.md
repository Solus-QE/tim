# tim — Y Combinator application (draft)

Last updated: 2026-05-30. This is the full, ready-to-paste answer set for
the standard YC application, answered specifically for tim. It supersedes
nothing in `docs/yc-pitch.md` — that file is the short pitch; this is the
long-form application. Where the two disagree, **this file is correct**
(see the AI-angle note at the bottom; we corrected an inaccuracy from the
pitch draft).

> **How to use this file.** Every bracketed token like `[N traders as of
> 2026-05-30]` is a placeholder that must be replaced with the real number
> at submission. Do not invent traction. If a number isn't real yet, leave
> the bracket and a teammate fills it from the live database before we hit
> submit. Trust is the product; a fabricated metric in a YC app is a
> founder-integrity failure, not a rounding error.
>
> **Honesty contract for this whole document.** tim is pre-license and
> pre-launch. No real money moves. No real allocations execute. All trade
> mirroring is *simulated* on paper accounts. Performance-fee figures are
> *displayed, not charged*. Every sentence below is written to be true on
> 2026-05-30 and to survive a regulator or partner reading it. If a claim
> would require us to be an RIA, it is flagged as post-license.

---

## Section 1 — Company

**Company name:** tim (working codename; rename decision is open before
submission — see `docs/roadmap.md` open questions).

**Company URL / website:**
- Live waitlist + marketing site: `[https://<prod-domain> — fill at submission]`
- Demo trader profile (verified track record, public): `[https://<prod-domain>/t/demo-quantflow]`
- Public verification page for that trader (re-hash the chain yourself):
  `[https://<prod-domain>/verify/demo-quantflow]`
- GitHub (read-only access for YC): `[https://github.com/<org>/tim — grant read access at submission]`

**If you have a demo, what's the URL?**
`[https://<prod-domain>/t/demo-quantflow]` — a public trader profile
rendering a cryptographically verified track record. It is clearly
labeled **DEMO** because the underlying trades are seeded, not a real
person's executions; the verification, the hash chain, and the math are
real and run live. Click "Verify" to re-compute the chain root yourself.

**Describe your company in 50 characters or less.**
`Verified marketplace: algo traders for investors`
(48 chars, ASCII-safe — preferred, since YC's box is plain text and a
unicode arrow can get mangled. Variant with a glyph, 46 chars:
`Verified marketplace: algo traders ⇄ investors`. Longer alternate that
sits exactly at the 50-char ceiling: `Cryptographically verified
algo-trader marketplace`. Re-count against YC's literal counter at
submission before pasting.)

**What does your company do? (the longer description box)**

tim is a US marketplace that lets a profitable individual algorithmic
trader manage outside capital without launching a hedge fund or holding
their own investment-adviser license. Traders connect Interactive
Brokers; we pull their executions directly from the broker and verify the
resulting track record with a cryptographic hash chain anchored to
Bitcoin, so the performance an investor sees is provably the performance
that happened — not a number the trader typed in. Accredited investors
browse verified profiles and (post-license) allocate capital that stays
in their own separately managed brokerage account; the trader's trades
mirror into it proportionally. The trader earns a performance fee only,
on a high-watermark basis, and operates as a sub-advisor under our RIA
umbrella so they don't need their own registration.

We are pre-license today. The verification engine, marketplace,
dashboards, simulated mirror, admin review queue, and a behavioral
stress-testing lab are all built and live. Money movement and live
execution are gated on the RIA/Series 65 step, which is the one thing
we have not yet cleared. Darwinex proved this model in Europe with $432M
allocated over 14 years. No one has built the US equivalent.

---

## Section 2 — Founders and team

**Who are your founders, and what makes this the right team?**

Two technical co-founders: a quant and a software engineer.

- **The quant** owns the trade engine, the verification math, the
  performance analytics (Sharpe, Sortino, max drawdown, time-weighted
  returns, FIFO equity reconstruction), and the Stress Lab behavioral
  simulator. This is the person who can look at a trader's ledger and
  reason about whether the edge is real.
- **The software engineer** owns the full product surface: the Next.js
  marketplace and dashboards, the FastAPI engine, the cryptographic hash
  chain, the security model (CSRF, rate limiting, signed-cookie sessions,
  the engine shared-secret boundary, an append-only admin audit log), and
  the Alpaca integration.

`[Fill founder names, prior companies/roles, and any quant-desk,
brokerage, or fintech-infra background at submission. If either founder
has shipped a regulated-finance or trading-systems product before, that
is the single highest-signal credential for this application — lead with
it here.]`

**Why this team specifically.** This product is two hard things stacked:
(1) trading + verification infrastructure that has to be exactly correct
because the hash chain is the trust, and (2) a regulated-finance go-to-
market. We can build (1) end-to-end ourselves — it is already built and
in the repo. (2) is real but bounded: it is one Series 65 holder or one
RIA umbrella partner, not a research problem. We would rather be the
team that has already built the hard technical thing and needs the
license, than the licensed team that still has to build the product. The
former is most of YC's edge applied to the smaller remaining risk.

**Where are you based / how long have you worked together?**
`[Fill location and working-relationship history at submission.]`

---

## Section 3 — Progress

**How far along are you? What's built, and what's live?**

We have a working two-service product (Next.js 15 web app + Python
FastAPI engine, one Postgres) in the repository. Below is an honest
breakdown, split into **shipped and real**, **shipped but simulated**,
and **deliberately not built (gated on license)**. We keep these
categories separate on purpose — conflating them is exactly the trust
failure the product is designed to eliminate.

**Shipped and real (this runs live; the output is genuine):**

1. **Cryptographic verification engine.** A SHA-256 hash chain over each
   trader's trades: every trade is hashed with the prior hash, so any
   single-byte tamper or reordering breaks the chain. Proven by an
   exhaustive test suite (`apps/engine/tests/test_hash_chain.py`) that
   asserts determinism, tamper detection, and anchor round-trips. This
   is the load-bearing trust primitive and it is real.
2. **Public, independent verification.** Anyone can hit `/verify/[slug]`
   and the engine rebuilds the chain from the database and confirms it
   matches the displayed trades. Verification goes *through the engine*
   as an independent re-computation, not a stored boolean.
3. **OpenTimestamps anchoring.** Chain roots can be committed to Bitcoin
   via the OpenTimestamps calendar (flag-gated; a stub is used offline in
   dev). This is what makes "verified" mean *mathematically provable*
   rather than "we promise."
4. **Performance analytics.** Total return, Sharpe, Sortino, max
   drawdown, win rate, and equity-curve reconstruction via FIFO matching
   — all in `Decimal`, never float, because the chain depends on exact
   arithmetic.
5. **Alpaca-only trade ingestion.** Traders connect Alpaca and we pull
   executions *from the broker*. There is deliberately no
   user-pasted-CSV path: a chain over data the trader typed proves only
   that they typed it. A deterministic `mock` backend handles the
   demo-without-credentials case; a `paper` backend reads from the Alpaca
   Trading API over HTTPS (read-only — we never place orders).
6. **Marketplace + profiles.** Public trader profiles, a browsable/
   filterable marketplace, leaderboard, how-it-works and regulatory
   disclosure pages, SEO/OG, sitemap.
7. **Accounts + waitlist.** Custom HMAC-signed-cookie sessions with
   single-use magic-link sign-in (no third-party auth provider), an
   email waitlist that writes to Postgres, investor and trader
   onboarding flows, express-interest with an aggregate demand signal,
   and a watchlist.
8. **Admin review queue.** New traders default to
   `pending_verification`; an admin must approve them before they're
   discoverable in the marketplace. Every admin action writes an
   append-only audit row in the same transaction. (Important nuance: the
   chain is *verifiable immediately* at `/verify/[slug]` — only
   marketplace *discoverability* is gated. We do not auto-verify.)
9. **Stress Lab (behavioral simulator), Phase 5a.** We distill each
   verified ledger into a descriptive "StrategyDNA" (instrument
   concentration, hold-period distribution, win/loss skew, position
   sizing, regime sensitivity — observable behavior only, never the
   trader's secret rules), then run it against a curated library of
   market regimes (2008 GFC, 2020 COVID, 1987, a secular bull, a sideways
   grind, a vol-of-vol spike) with a deterministic behavioral simulator.
   Output: a projected equity path, worst-case drawdown, and recovery
   time, with a strong "this is a simulation, not a prediction"
   disclaimer. On top sits an **Investor Persona Lens**: four
   deterministic archetypes (Capital Preserver, Growth Seeker,
   Risk-Parity Allocator, Regime Skeptic) each read the same result and
   render a verdict. The *spread* between them is the headline — we never
   present a split as a recommendation. No LLM, fully reproducible,
   cached by `(trader, regime, chain-root)`. There is also a multi-regime
   comparison view and an investor-dollar overlay that scales the
   simulated curve to a viewer's allocation (pure linear scaling, since
   mirroring is exactly proportional).
10. **Security posture.** Every state-changing web route runs same-origin
    (CSRF) check → rate limit → session/admin guard → strict input
    validation, and the engine's mutating routes require a constant-time-
    compared shared secret. Documented in `docs/security.md`.

**Shipped but simulated (built, runs, clearly labeled — NOT live trading):**

- **Trade mirroring.** The engine replays a trader's executions into
  simulated investor accounts with proportional sizing, partial-fill and
  fractional-share handling, and per-investor P&L. This is a *paper*
  simulation. No investor's real account is touched. The side-by-side
  mirror dashboard is the Phase 3 centerpiece.
- **High-watermark performance fee.** Computed and *displayed* on both
  investor surfaces (`apps/engine/engine/mirror/fees.py`,
  `apps/web/src/lib/performance-fee.ts`, tested in `test_fees.py`). It is
  a calculation shown for transparency. **No fee is charged. No money
  moves.**
- **Demo data is labeled.** Every seeded trader carries `is_demo_seed`
  and renders a DEMO banner. We never present synthetic performance as
  real.

**Deliberately NOT built (gated on RIA license — see Section 8):**

- Any money-movement, custody, or transfer-authority path.
- Live (non-paper) trade execution into a real investor account.
- Charging any fee for advice.
- Accredited-investor KYC via Parallel Markets and LOI e-signature via
  DocuSign are integrated in *sandbox/planned* form, not live capital.

**Traction (fill at submission — do not invent):**
- `[N traders onboarded with a verified chain as of 2026-05-30]`
- `[N accredited investors signed up as of 2026-05-30]`
- `[$X in stated, non-binding allocation interest via LOIs as of 2026-05-30]`
- `[Waitlist size and 30-day site traffic as of 2026-05-30]`
- `[RIA umbrella partner conversations: count + furthest stage]`
- `[Series 65 status: which founder, study start date, target sit date]`

**How fast are you moving?** `[Fill: e.g. "Phases 0–3 and Stress Lab 5a
shipped between <start> and 2026-05-30." Use real commit history; do not
round up.]`

---

## Section 4 — The idea

**Why this, why now, and why hasn't anyone done it?**

**The gap.** A profitable individual algo trader in the US has three bad
options to manage outside money: launch a hedge fund (six figures of
legal/admin and an investor base before day one), get their own RIA
license and build the infrastructure solo, or quietly run friends-and-
family money in a gray area. An accredited investor who wants systematic
algo exposure has two bad options: a 2-and-20 hedge fund with a high
minimum and a quarterly PDF, or copy-trading products that are either not
US-legal for profit-sharing or not verified. The talent and the capital
both exist; the rails between them don't.

**Why now.** Three enablers converged only recently:
- **Cryptographic verification at retail cost/latency.** Anchoring a
  track record to a public blockchain cheaply and reliably is a last-few-
  years capability. Before it, "verified track record" meant "trust me."
  This is the genuinely new piece and it's the moat.
- **Programmatic brokerage APIs for SMA mirroring** (e.g. the Alpaca
  Broker API) for retail-scale separately managed accounts are younger
  than people assume.
- **Programmatic accredited-investor verification** (e.g. Parallel
  Markets) with SEC-defensible records is recent.
- The **RIA sub-advisor structure** is 50+ years old — but nobody had
  combined it with the three above.

**Why hasn't anyone done it?** Two real reasons and one structural one:
1. **Regulatory complexity** scares off solo builders — SMAs, sub-advisor
   structure, Series 65, state filings. This is the friction we
   systematically absorb so the individual quant doesn't have to.
2. **The trust technology didn't exist** until recently (above).
3. **The incumbents are the wrong shape.** A hedge fund won't build this
   — it cannibalizes their fee structure. A retail broker won't — they
   have no RIA appetite. **Interactive Advisors (an IBKR subsidiary)
   solved the mirror-execution technology at retail scale but gated it
   to RIAs** — every portfolio manager must already be a licensed
   adviser, which excludes exactly the individual quant with a $50K
   account and a real edge, and it's fee-mostly, not performance-fee.
   **Darwinex proved the open-marketplace model with $432M allocated —
   but is UK/EU-regulated and cannot legally serve US capital.** The
   exact US combination (open marketplace + sub-advisor RIA umbrella +
   performance fee + cryptographic verification + SMA structure +
   accredited-investor focus) is unoccupied. That's the wedge.

The one-liner for the partner room: **"Darwinex did this in Europe with
$432M. Interactive Advisors solved the technology in the US but gated it
to RIAs. We're the open US version with verification neither has."**

---

## Section 5 — Market

**How big is this market?**

- **Anchor comparable:** Darwinex allocated **$432M** in Europe over 14
  years as a single offshore platform — direct evidence the model holds
  real capital.
- **Top-down ceiling:** global hedge fund AUM is on the order of
  **$5T**. We do not need a large share. A **0.1% capture ≈ $5B in
  allocated AUM**; at our performance-fee take rate that is **on the
  order of ~$100M in annual revenue** *in a fully-licensed, scaled
  steady state.* This is a sizing illustration, not a forecast, and it
  assumes the license is in place.
- **Bottom-up wedge:** the serviceable beachhead is US-based individual
  algorithmic/systematic traders with a verifiable brokerage track record
  and a real edge, matched to US accredited investors seeking systematic
  exposure outside a hedge-fund wrapper. `[If we have a defensible
  estimate of the US individual-quant population or the API-broker
  pro-retail segment, insert it here with a source. Otherwise leave this
  qualitative — do not fabricate a TAM number.]`

**Keep these defensible.** The $432M is sourced (`docs/competitive.md`).
The $5T and the 0.1%-capture math are explicitly framed as illustrative
and post-license. We do not present pre-license simulated activity as
AUM.

---

## Section 6 — Competition

**Who are your competitors, and why don't they win?**

The exact concept does not exist in the US today. The adjacent products
and why each isn't us (full table + sources in `docs/competitive.md`):

| Platform | What it is | Why it isn't us |
|---|---|---|
| **Darwinex** | UK/EU platform doing essentially this; $432M allocated | Not US-regulated; can't serve US traders or investors. No cryptographic verification. |
| **Interactive Advisors** (Covestor, IBKR subsidiary) | US, SEC-registered since 2008; ~68 curated portfolios | Every PM must themselves be an RIA → the individual quant can't list. Curated, not open. Fee-mostly, not performance-fee. |
| **Collective2** | US signal-subscription marketplace | Flat monthly fee, no profit share, manual copying, no cryptographic verification. Different product. |
| **Tradetron** | India-focused strategy marketplace | Not SEC-registered for US SMA capital. Subscription model. |
| **Numerai** | Crowdsourced hedge fund (data scientists submit models) | Pooled fund, no individual-trader-to-investor relationship. |
| **eToro / social copy** | International social/copy broker | Not US-licensed for profit-sharing capital allocation; CFD/crypto focus. |

**The positioning sentence:** *Interactive Advisors solved mirror
execution at retail scale but closed it to RIAs; Darwinex proved the open
marketplace but can't touch US capital. We combine the two — open
marketplace under a sub-advisor RIA umbrella — and add cryptographic
verification that neither has.*

**Where we're vulnerable (we say this unprompted):**
- *Darwinex charters or acquires a US RIA shell.* They've had 14 years
  and haven't. Mitigation: first-mover trader-side network effects,
  US-specific compliance integration, and the verification moat they'd
  build from zero.
- *Interactive Advisors opens to non-RIA managers.* Structurally hard
  for a conservative IBKR subsidiary. Mitigation: lock in verified
  trader-side network effects first.
- *YC funds a competing team.* Real risk — this thesis will land in an
  RFS eventually. Mitigation: be first with real users and a partial
  moat (the verification chain + the Stress Lab).

---

## Section 7 — Money / business model

**How do you make money?**

**Performance fees only, on a high-watermark basis.** When a trader makes
money for an investor's separately managed account, the trader earns a
share of the *new* profit above the prior peak (the high-watermark, so an
investor never pays twice for recovering the same dollar). The platform
takes a cut of that performance fee. No management fee on idle capital;
the trader is paid for performance, the investor pays only when ahead of
their watermark.

**Structure:** capital stays in the investor's **own** separately managed
brokerage account. We never take custody. The trader operates as a
**sub-advisor under our RIA umbrella** and directs proportional mirrored
trades; the investor's money is theirs throughout.

**Explicit pre-license statement:** **no money moves today, and there is
no revenue today.** The high-watermark performance-fee engine is built
and *displayed* for transparency (`apps/engine/engine/mirror/fees.py`,
`apps/web/src/lib/performance-fee.ts`), but **nothing is charged and
nothing is custodied.** All mirroring is simulated on paper accounts.
Revenue begins **only after** the RIA license/partnership is in place and
the first real allocation executes. Any revenue projection in this
application (Section 5) is explicitly a post-license steady-state
illustration.

**Why this model is the right one:** it aligns trader and investor (the
trader earns only when the investor gains), it avoids charging fees for
advice pre-license (which we legally cannot do), and the SMA structure
means we are infrastructure between two parties rather than a custodian
of pooled capital.

---

## Section 8 — Legal / regulatory

**This must match `docs/regulatory.md` exactly. Do not overclaim.**

**What law applies.** The **Investment Advisers Act of 1940**. Operating
a marketplace where one person's trades get mirrored into another
person's account, for compensation, is investment advice. There is no
clever way around it: the platform must *be* or *operate under* a
Registered Investment Adviser. We are not pretending otherwise.

**What we are today.** **Not** a registered investment adviser. **Not**
soliciting or accepting capital. The platform is fully functional for
**verification, onboarding, KYC, marketplace discovery, and simulation**;
**live execution and money movement are gated on licensure.**

**What is explicitly allowed pre-license (and is all we do):**
- Build the technology.
- Onboard traders and verify their track records.
- Onboard accredited investors and KYC-verify them.
- Run a waitlist.
- Collect **non-binding** letters of intent expressing future allocation
  interest, with no money changing hands.
- Demonstrate the platform with synthetic data **clearly labeled** as
  such.
- Market the product truthfully, including its pre-launch status.

**What we explicitly do NOT do pre-license:**
- Take custody of or control over anyone's money.
- Execute any trade on behalf of another person.
- Charge any fee for investment advice.
- Represent that we are currently a registered adviser.
- Present synthetic demo data as if it were real.

**The path to live.** Two routes, pursued in parallel:
1. **RIA umbrella partnership** — operate as a sub-advisor of an existing
   RIA. ~1–4 weeks, low setup cost, revenue share to the partner. **The
   likely first step for YC timing.**
2. **Direct SEC/state registration** with a founder who holds the
   **Series 65** (the Uniform Investment Adviser Law Examination — 130
   questions, 72% to pass, ~2–3 months of study, ~$190, no FINRA
   sponsorship required to sit). 4–8 months and higher cost, kept as the
   later step once we have revenue traction.

Under $100M AUM we register at the **state** level; over $100M, with the
**SEC**. Pre-launch we register with no one.

**Why this is robust.** The sub-advisor-under-an-RIA-umbrella structure
is 50+ years old and underpins every wirehouse. A rule change that broke
it would break far more than us — possible, but the kind of tail risk
that isn't specific to this company.

**Standard caveat (verbatim intent from `docs/regulatory.md`):** this
reflects our internal understanding, not legal advice; we are not
lawyers; before anything touches real money we will have engaged actual
securities counsel.

---

## Section 9 — Anticipated YC partner questions

Expanded from `docs/yc-pitch.md`. These are the questions we expect in
the interview and our short, direct answers.

**Q: Why hasn't anyone done this?**
Regulatory friction that we absorb so the individual quant doesn't have
to, plus a trust technology (cheap public-blockchain anchoring) that's
only recently viable. Interactive Advisors built the execution tech but
gated it to RIAs; Darwinex built the marketplace but is offshore. Neither
has cryptographic verification. The combination is open.

**Q: How big can this get?**
$432M is the proven European comparable. Against ~$5T global hedge-fund
AUM, a 0.1% capture is ~$5B allocated ≈ ~$100M annual revenue at our take
rate — *post-license, steady state.* We treat this as sizing, not a
forecast.

**Q: What happens when Darwinex enters the US?**
They've had 14 years and haven't. We get there first with the
verification moat and trader-side network effects. A US entry means
chartering/acquiring an RIA and building verification from zero.

**Q: What if the SEC changes the rules?**
We're conservative: the sub-advisor RIA-umbrella structure is 50+ years
old. A change targeting it would target every wirehouse. Unlikely, and
not specific to us.

**Q: What's the worst-case investor outcome, and how is it mitigated?**
A trader manipulating their own account to harm mirrored investors. The
mitigation is structural: investor and trader hold the **same positions,
same direction, same time, proportional to allocation** — manipulation
that hurts an investor hurts the trader more. And because every trade is
hash-chained and broker-sourced, after-the-fact tampering with the record
is detectable.

**Q: Isn't the demo just fake data?**
The *trades* in the demo are seeded and labeled DEMO — we are explicit
about that. The *verification, hash chain, anchoring, analytics, mirror
math, and stress simulation* are all real code running live. We refuse to
dress synthetic performance as real; that refusal is the product.

**Q: You're pre-license — what stops a licensed incumbent from just
shipping this?**
Culture and structure (covered above), plus we'll have the trader-side
network and the verification record before they move. The license is our
gap; the product is theirs to still build.

**Q: What's the AI angle?**
**AI is the *user*, not the pitch.** The traders we serve increasingly
run ML-driven systematic strategies on small personal accounts; we're the
rails that let that talent scale to managing real capital. On the
*platform* side, AI is deliberately narrow and defensible: **fraud /
anomaly detection on trader behavior**, and the **Stress Lab disclosure
simulator** (which models how a strategy might behave under historical
and synthetic regimes and *shows the investor* — the investor still
decides). We do **not** use AI to match investors to traders or to steer
allocations. AI-steered allocation creates Reg BI / suitability exposure
for little product value, and the marketplace's filters/ranking plus the
hash chain already solve the real problem ("is this trader real"). See
the AI-matching correction note below.

**Q: What do you want from YC?**
Capital, network, and the credibility that makes the RIA-umbrella
conversation easy — a warm intro to the right partner RIA or compliance
counsel compresses our single biggest timeline risk.

---

## Section 10 — What we'll send with the application

- Live waitlist site URL (with traffic stats by submission).
- Demo trader profile URL (`/t/demo-quantflow`) and its `/verify` page.
- Read-only GitHub access.
- The competitive matrix (`docs/competitive.md`).
- A 1-minute founders' demo video walking the verify page and the Stress
  Lab. `[Record before submission.]`
- Anonymized LOI counts + stated-$ interest. `[Fill from DB.]`

**Still needed before we hit submit (open items, not claims):**
- `[Real trader / investor / LOI numbers from the live DB.]`
- `[A signed letter of intent from one RIA umbrella partner — or the
  furthest-stage conversation, stated honestly.]`
- `[One founder with Series 65 in progress, with a documented study
  schedule.]`
- `[Founder bios/credentials in Section 2.]`
- `[Final brand/name decision.]`

---

## Appendix — Correction note: the AI-investor-matching claim

`docs/yc-pitch.md` (its "What's the AI angle?" answer) listed **investor
matching** as a platform AI use. **That is inconsistent with our own
constraints and is not claimed anywhere in this application.**

- `CLAUDE.md` and `docs/roadmap.md` (Phase 5, "Why this isn't applied to
  investor matching") explicitly forbid AI-steered investor↔trader
  matching: it's a Reg BI / suitability third-rail for low product value,
  since the marketplace's ranking/filters already solve discovery and the
  hash chain solves the real trust gap.
- This application therefore reframes the AI angle to exactly two
  platform uses — **fraud/anomaly detection** and the **Stress Lab
  disclosure simulator** (a disclosure tool; the investor decides) — plus
  the framing that **AI is primarily the *user*** (quants running ML
  strategies). No investor-matching claim appears in Section 1 or
  Section 9.
- **Action for a human:** when refreshing `docs/yc-pitch.md` before
  submission, delete "and investor matching" from its AI-angle line so
  the two documents agree. This file is already correct.
