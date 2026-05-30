# tim — RIA / umbrella-partner outreach package

Last updated: 2026-05-30. Internal working document. This is the
outreach package for Phase 4's "identify 5–10 RIAs, send intro deck"
deliverable (see [roadmap.md](roadmap.md), Phase 4). It exists so that
when we open the partner conversation we describe the *real* legal model
and the *real* product — not generic advice.

> **Read [regulatory.md](regulatory.md) first.** Everything here is bound
> by it. The single most important fact for every partner conversation:
> **no money has moved, no allocation has executed, and none will until a
> partnership (or our own registration) makes it legal.** We are seeking
> the partnership that *enables* going live. We are not operating an
> advisory business today and must never imply we are.

> **Honesty constraints (hard).**
> - Do not imply live operation, AUM, or revenue. The mirroring engine is
>   a *simulation* on paper accounts; demo data is labeled `is_demo_seed`.
> - Do not fabricate firm names, contact names, emails, or prior
>   conversations. The candidate list below is **categories + a few named
>   firms as illustrative reference points only**, each flagged
>   "verify current offering before contacting." We have spoken to none of
>   them as of 2026-05-30.
> - This is not legal advice. Counsel reviews any agreement before signing.

---

## 1. Why we need a partner at all (the structural problem in one paragraph)

Operating an open marketplace where one person's trades get mirrored into
another person's account is investment advice under the Investment
Advisers Act of 1940. There is no clever reading around it (regulatory.md).
So tim must either *be* an RIA or *operate under* one. Direct registration
is 4–8 months and $20K–$60K up front; an umbrella partnership is 1–4 weeks
and a revenue share (regulatory.md's comparison table). For YC timing and
capital efficiency, the umbrella path wins, and direct registration stays
as a later step once we have traction. This document pursues the umbrella
path.

The proposed structure: **individual algorithmic traders are sub-advisors
under a partner RIA's umbrella.** The partner RIA holds the advisory
registration, the discretion, and the supervisory obligation. tim is the
technology and operations layer — verification, onboarding, the
marketplace, the mirroring engine, books-and-records support. Investor
capital never leaves the investor's own Separately Managed Account (SMA)
at the custodian; nothing is pooled; tim never takes custody.

---

## 2. Target partner profile

We are looking for one of three adjacent things (in rough order of fit):

1. **A sub-advisory-friendly RIA** willing to act as the umbrella under
   which vetted individual algo traders are onboarded as sub-advisors
   (or as model providers under the RIA's discretion), supervised by the
   RIA's CCO.
2. **A turnkey / sub-advisory platform** — a TAMP (turnkey asset
   management platform), a model-marketplace / SMA-overlay provider, or a
   "platform RIA" that already runs third-party strategies in client SMAs
   and has the supervisory and operational machinery for it.
3. **A compliance-as-a-service / "RIA-in-a-box" umbrella** that hangs
   independent advisers and sub-advisers under a shared ADV and CCO
   function, and is comfortable with a technology partner driving the
   strategy flow.

### Ideal-partner criteria (the scorecard)

| Criterion | Why it matters | Must-have / Nice-to-have |
|---|---|---|
| **Custody-agnostic, or Alpaca-friendly** | Our verification reads from Alpaca's Trading API, and the post-license managed-SMA mirroring is planned on the Alpaca Broker API. A partner already comfortable with Alpaca — or indifferent to custodian — removes the largest integration risk. | Must-have (Alpaca comfort *or* custody-agnostic) |
| **Comfortable with performance-fee SMAs for accredited investors** | Our model is performance-fee-only on a high-watermark basis. Performance fees are permitted but constrained (the client must be a "qualified client" under Advisers Act Rule 205-3). A partner who already runs performance-fee mandates has solved this. | Must-have |
| **Willing to onboard non-licensed sub-advisors under supervision** | The whole point: the individual quant has an edge but not a Series 65. The partner must be willing to supervise unlicensed strategy providers (model-provider or properly structured sub-advisory relationship) rather than require every trader to be an RIA. This is the exact gate Interactive Advisors does *not* clear (competitive.md). | Must-have (this is the deal) |
| **Has a CCO and a real compliance program** | Supervision, books-and-records, ADV Part 2, marketing-rule review (SEC Marketing Rule, 17 CFR 275.206(4)-1) all run through the CCO. No CCO, no partnership. | Must-have |
| **SMA / separately-managed structure (no commingling)** | Capital stays in the investor's own account. This is central to the pitch and to keeping tim out of custody. | Must-have |
| **Open to a technology + operations partner driving flow** | We are not asking them to build anything; we bring the platform and the pipeline. They must be culturally OK with that division of labor. | Strong nice-to-have |
| **Accredited / qualified-client investor base or appetite** | We bring accredited investors via the marketplace; a partner who already serves that segment shortens diligence. | Nice-to-have |
| **State or SEC registration footprint that fits launch** | Under ~$100M AUM is state-registered; over is SEC (regulatory.md). Early on we're likely state-level; a partner whose registration covers our initial investor states is cleaner. | Nice-to-have (diligence item) |
| **Reasonable, transparent economics** | regulatory.md anticipates a 5–25% revenue share. We need the split to leave the trader's performance-fee share and tim's take intact. | Diligence item |

### Disqualifiers

- Anyone who needs **custody of client assets** to participate (breaks the
  SMA / no-custody thesis).
- Anyone who requires **every strategy provider to be a licensed RIA**
  (that's Interactive Advisors' closed model — it excludes our entire
  trader supply).
- Anyone pushing a **pooled-fund / commingled** structure (we are SMA, not
  a fund; pooling changes the regulatory surface entirely).
- Anyone uncomfortable with **truthful pre-launch status** — we will not
  overstate traction to win a partner.

---

## 3. Candidate partners and partner categories (5–10)

> **Read this carefully.** The numbered entries are *categories*. Where a
> named firm appears, it is an **illustrative public reference point** to
> make the category concrete — **not** an endorsement, not a contact, and
> not evidence of any relationship. **Every named firm is flagged "verify
> current offering before contacting"** because TAMP/RIA offerings,
> custodial relationships, and sub-advisory appetite change frequently and
> our knowledge has a cutoff. Confirm the live offering, the CCO, and the
> custody model directly before any outreach.

1. **Turnkey Asset Management Platforms (TAMPs).**
   Platforms that run third-party model portfolios inside client SMAs and
   handle the operational overlay (billing, rebalancing, reporting). The
   closest structural analog to what we need: they already intermediate
   between strategy providers and end-client accounts.
   *Illustrative public reference points (verify current offering before
   contacting):* Envestnet, AssetMark, Orion (Orion Portfolio Solutions),
   SEI, Adhesion Wealth, GeoWealth. *Fit caveat:* most are built around
   licensed advisers/managers and traditional SMA models — confirm whether
   they will supervise an *unlicensed* individual strategy provider
   sourced by a technology partner, or whether they'd require our traders
   to come in as a model-provider feed under tim's own (future) RIA.

2. **Sub-advisory networks / model marketplaces.**
   Firms whose business *is* connecting strategy providers to advisers'
   client accounts as sub-advisors or model providers. Their entire
   machinery (agreements, supervision, fee splits) is the thing we need.
   *Illustrative reference points (verify before contacting):* model
   marketplaces and SMA networks run by the larger custodians and by the
   TAMPs above. *Fit caveat:* same unlicensed-provider question as (1).

3. **"Platform RIA" / adviser-aggregator umbrellas.**
   RIA aggregators and "supported independence" platforms that hang many
   advisers under a shared registration, ADV, and compliance function.
   Some operate an in-house investment platform that runs third-party
   strategies. *Illustrative reference points (verify before contacting):*
   the large aggregator/partnership platforms in the independent-RIA space.
   *Fit caveat:* aggregators usually onboard *advisers*, not *strategies* —
   we'd need the rarer variant that will supervise a strategy provider.

4. **Compliance-as-a-service / "RIA-in-a-box" umbrellas.**
   Firms that provide outsourced compliance, a shared ADV, and CCO
   coverage — and in some cases an umbrella registration that independent
   managers operate under. *Illustrative reference points (verify before
   contacting):* outsourced-compliance and RIA-formation service providers
   (e.g., the well-known RIA-compliance consultancies and formation shops).
   *Fit caveat:* many of these *advise on* registration rather than *being*
   the umbrella RIA themselves — confirm which model the firm offers.

5. **Alpaca-ecosystem RIAs and advisers already using Alpaca.**
   Because our verification reads from Alpaca and the post-license
   mirroring is planned on the Alpaca Broker API, an RIA that already
   uses Alpaca (or its Broker API for managed accounts) is the
   lowest-integration-risk partner. *How to source:* Alpaca's partner /
   broker-API directory and advisers who publicly run Alpaca-based SMA
   strategies. *Fit caveat:* confirm performance-fee comfort and
   willingness to supervise unlicensed providers.

6. **Performance-fee / liquid-alternatives SMA boutiques.**
   Smaller RIAs that already run performance-fee mandates for qualified
   clients in separately managed accounts (often systematic / quant /
   managed-futures-adjacent). They have *already* cleared the
   qualified-client and performance-fee hurdles, which is half our problem.
   *How to source:* SEC IAPD / Form ADV full-text search for advisers
   disclosing performance-based fees and SMA business; quant/CTA-adjacent
   boutiques. *Fit caveat:* size and operational capacity vary widely.

7. **Emerging-manager incubator / first-loss & seeding platforms.**
   Platforms whose business is standing up and supervising emerging
   managers under a shared structure. Conceptually adjacent: they already
   solve "let a talented manager run capital without building a full firm."
   *Fit caveat:* many are fund-oriented (pooled), not SMA — confirm SMA
   capability and that the structure doesn't pull us into a fund model.

8. **Independent boutique RIAs with a fintech-partnership appetite.**
   A single mid-sized RIA with a forward-leaning CCO can be a *better*
   first partner than a big platform: faster decision, real ownership of
   the relationship, willing to co-design. *How to source:* warm intros
   from YC network, fintech-friendly RIAs, advisers already publishing
   about systematic strategies. *Fit caveat:* must have genuine compliance
   capacity, not just willingness.

> **Sourcing tools (all public, all free to start):** SEC **IAPD**
> (adviserinfo.sec.gov) and **Form ADV full-text search**
> (adviserinfo.sec.gov/compilation) to filter for advisers disclosing
> performance-based fees, SMA business, and sub-advisory arrangements;
> Alpaca's partner / broker-API directory for Alpaca-native RIAs; YC alumni network and
> warm fintech intros for the boutique path. **Build the actual
> shortlist from these before sending anything** — that is the human step
> this document deliberately stops short of, because a real shortlist
> needs live verification we can't responsibly fabricate.

---

## 4. The intro deck — slide-by-slide outline (11 slides)

Tone: serious finance. No emojis. Numbers honest and labeled. Built to be
read in five minutes by a CCO or platform head, not pitched on a stage.

1. **Title / one-line frame.**
   "tim — verified individual algo traders as sub-advisors, in the
   investor's own SMA." Sub-line: pre-launch; seeking an RIA umbrella
   partner to go live. One sentence stating we are not yet operating and
   no client money has moved.

2. **The problem (two-sided gap).**
   Profitable individual algo traders can't legally manage outside capital
   without a hedge fund or their own RIA. Accredited investors who want
   that exposure are stuck with 2-and-20 funds or nothing. A compact table
   of the trader's bad options and the investor's bad options.
   (Source: roadmap.md context, yc-pitch.md.)

3. **Why now / why it's never been built in the US.**
   Cryptographic timestamping at retail cost, programmatic brokerage
   APIs for SMA mirroring (e.g. the Alpaca Broker API), and
   accredited-verification infra are all recent; the sub-advisor
   structure is old but nobody combined them. Interactive Advisors solved
   the *technology* but gated it to RIAs; Darwinex proved the
   *marketplace* but is offshore and can't serve US capital.
   (Source: competitive.md.)

4. **The differentiator — cryptographic verification (the lead).**
   This is the slide that makes us not-a-copy-trading-app. Every trade is
   pulled directly from the broker (Alpaca), hashed into an append-only
   SHA-256 chain, and the chain root is anchored to Bitcoin via
   OpenTimestamps. Anyone can independently re-hash the displayed trades
   and confirm the chain at `/verify/[slug]`. **For a partner this is a
   compliance asset:** an independent, tamper-evident books-and-records
   trail over every track record they'd be supervising.

5. **What exists today (the working product, labeled honestly).**
   Live: the hash-chain verification engine, Alpaca-only trader onboarding
   (server-side re-fetch on submit — no user-pasted trade lists), the
   marketplace + leaderboard, the trader profile and public verify page,
   the trade-**mirroring simulation** on paper accounts, the high-watermark
   performance-fee calculation (simulated, display-only), the admin review
   queue, and the Stress Lab behavioral simulator. Explicitly: the
   mirroring is simulation, the demo trader is labeled DEMO, no money moves.

6. **The proposed structure (the core slide).**
   A simple diagram: Investor's own SMA at the custodian ← mirrored,
   proportionally → Trader's signals, under the **Partner RIA umbrella**
   (holds registration, discretion, supervision), with **tim** as the
   technology + operations + verification layer. Capital never leaves the
   investor's account; nothing is pooled; tim never takes custody. Traders
   are sub-advisors / model providers supervised by the partner's CCO.

7. **The compliance & supervision model.**
   How traders get vetted (verification + admin review + the partner's
   own onboarding), how discretion and supervision sit with the partner,
   how the verification chain doubles as books-and-records, marketing-rule
   posture (truthful, simulation labeled, qualified-client gating for
   performance fees). Frame: we *reduce* the partner's diligence burden,
   not add to it.

8. **What we need from the partner.**
   Umbrella registration to operate under; CCO supervision of sub-advisors;
   sign-off on the SMA + performance-fee structure; and a path to flip the
   already-built mirroring engine from simulation to live execution under
   their discretion. Short, concrete, bounded.

9. **What the partner gets.**
   A revenue share on performance fees with zero technology build on their
   side; a vetted, verification-backed pipeline of strategies and
   accredited investors; an independent tamper-evident audit trail over
   every track record; and first position in a category that does not yet
   exist in the US.

10. **Traction (placeholder — fill before sending).**
    Working product (link to live verify page + demo trader + read-only
    repo). Waitlist counts, trader/investor signups, and stated (non-binding)
    allocation interest **go here as real numbers**; until then this slide
    says "pre-launch; product live, pipeline building" and shows the
    product, not invented metrics. (Mirrors yc-pitch.md's "numbers go in
    as they come in.")

11. **The ask + next step.**
    A 30-minute call to walk the CCO through the verification chain and the
    proposed structure, and to scope a pilot under their umbrella. One
    contact line. Restate: pre-launch, seeking the partnership that lets us
    go live, counsel reviews any agreement.

> **Appendix slides (optional, keep in back pocket):** the verification
> deep-dive (hash chain + OpenTimestamps), the Stress Lab behavioral
> simulator (forward-looking *disclosure*, not advice), and the
> competitive matrix from competitive.md.

---

## 5. Cold-outreach email template

Short, credible, plain. From a technical founder. No hype, no emojis. Fill
the bracketed fields per recipient; do not send with placeholders.

**Subject:** Sub-advisory umbrella for verification-backed algo strategies (SMA, performance-fee)

> Hi [First name],
>
> I'm a technical co-founder of tim. We've built a platform that verifies
> individual algorithmic traders' track records cryptographically — each
> trade is pulled directly from Alpaca, hashed into an
> append-only chain, and the chain root is anchored to Bitcoin, so anyone
> can independently confirm the record hasn't been altered.
>
> We're pre-launch and deliberately have not moved any client money. The
> structure we want to run: accredited investors keep capital in their own
> SMA, a trader's signals mirror in proportionally, and the traders operate
> as supervised sub-advisors under an RIA umbrella — performance-fee only,
> high-watermark. We're looking for that umbrella partner. [Firm] stood out
> because [one specific, true reason — e.g. you already run performance-fee
> SMAs / you supervise third-party strategies on your platform].
>
> The verification chain is, in effect, an independent, tamper-evident
> books-and-records trail over every track record you'd supervise — which
> we think makes the compliance side easier, not harder.
>
> Would a 30-minute call make sense? I can walk your CCO through the
> verification mechanism and the proposed structure, and you can tell us
> where it does and doesn't fit. Live demo and a read-only repo available
> on request.
>
> Best,
> [Name]
> [Role], tim · [email] · [link to live verify page]
>
> *tim is pre-launch and not currently a registered investment adviser; we
> are not soliciting investors or moving client funds. This note is an
> exploration of a potential business partnership.*

### One-paragraph follow-up (send ~5–7 business days later if no reply)

> Hi [First name] — following up briefly. The short version: we've built
> the verification, onboarding, and mirroring technology (the mirroring runs
> as a paper-account simulation today); the one piece we need to go live is
> an RIA umbrella to supervise the traders as sub-advisors, with investor
> capital staying in each investor's own SMA. If this isn't the right fit
> for [Firm], I'd be grateful for a pointer to anyone you think it would
> suit. Happy to send the deck or a five-minute demo link either way.
> Thanks for considering it. — [Name]

---

## 6. Structural FAQ — what they'll raise, answered conservatively

Answers are consistent with [regulatory.md](regulatory.md). When in doubt,
the answer concedes regulatory primacy to the partner and defers to counsel.

**Q: Who holds discretion over client accounts?**
The partner RIA. tim provides the technology, the verified signal, and the
operations; investment discretion and the advisory relationship sit with
the registered partner. Traders act as sub-advisors / model providers under
the partner's discretion and supervision. (regulatory.md: the platform must
*be* or *operate under* an RIA.)

**Q: Who supervises the traders, and how?**
The partner's CCO, under the partner's compliance program. tim supports
supervision with: Alpaca-only onboarding (track records are re-fetched
server-side from the broker, never user-pasted), an admin review queue
where new traders default to `pending_verification` until approved, and the
cryptographic verification chain as an independent record. We expect the
partner to apply their own onboarding and supervisory procedures on top; we
make those cheaper, we don't replace them.

**Q: Does tim ever take custody of client money?**
No. Capital stays in the investor's own SMA at the custodian. Nothing is
pooled or commingled. Trades mirror proportionally into the investor's own
account. Avoiding custody is a deliberate design goal (regulatory.md:
"accepting any custody of, or control over, anyone else's money" is on the
not-allowed list pre-license, and the SMA structure keeps it off the table
post-license too).

**Q: Where does liability sit?**
Advisory liability for the supervised activity sits with the registered
partner, as the adviser of record — which is the consideration behind the
revenue share. tim carries product/technology responsibility for the
platform (verification integrity, mirroring accuracy, uptime, security).
The precise allocation, indemnities, and insurance (E&O) are exactly what
the partnership agreement specifies and what counsel reviews on both sides.
We are not asking a partner to take on liability they can't supervise —
that's why supervision and discretion stay with them.

**Q: How do the economics / fee splits work?**
Performance-fee only, high-watermark, charged to qualified clients
(performance fees require the client to be a "qualified client" under
Advisers Act Rule 205-3 — we gate for this). The performance fee is split
among the trader (their share), the partner RIA (the umbrella's revenue
share — regulatory.md anticipates 5–25%), and tim. Exact numbers are a
negotiation; the constraint is that the split leaves all three parties whole
and is fully disclosed to the investor. There are **no** management fees and
**no** money-movement happening today — the fee engine is built and
*simulated/display-only* pre-launch.

**Q: Is this a fund? Are you pooling capital?**
No. It is separately managed accounts — each investor's own account, their
own custodian, their own positions, proportional to their allocation. Not a
pooled vehicle. This keeps us out of fund-formation and custody questions
entirely.

**Q: What's the verification chain, and why should compliance care?**
Every trade is pulled from Alpaca, serialized deterministically, and hashed
into an append-only SHA-256 chain (each link includes the prior hash, so any
edit anywhere breaks every subsequent link). The chain root is periodically
anchored to the Bitcoin blockchain via OpenTimestamps, giving an independent
"this existed by this date and hasn't changed" proof. The chain is
**read-only** by design — the verification, mirroring, and stress tooling
all read it; nothing rewrites it. For a CCO, that is a tamper-evident,
independently checkable books-and-records trail over every track record
being supervised — a compliance asset, not a liability.

**Q: What does the Stress Lab do, and is it advice?**
It's a forward-looking behavioral simulator: it distills a trader's observed
behavior into a descriptive fingerprint and projects how it might perform
under curated market regimes (2008-style, 2020-style, etc.), shown to the
investor as a *disclosure* tool with strong "this is a simulation, not a
prediction, not advice" framing. It does not steer allocations and it never
writes synthetic trades into the verification chain. We'd want the partner's
counsel to review the disclaimers before it goes live with real traders.

**Q: You're pre-launch — what have you actually proven?**
The technology works end to end: verification chain (with a passing test
suite as its anchor), Alpaca onboarding, marketplace, mirroring **simulation**,
the performance-fee calculation (simulated), the admin queue, and the Stress
Lab. What we have *not* done — deliberately — is move any client money or
execute any allocation. That is precisely the step a partnership unlocks.
Waitlist and stated-interest numbers are real where shown and absent where
not; we will not inflate them to win a partner.

**Q: Why us / why should a partner trust the build?**
Technical founders (quant + CS). The verification crypto, the mirroring
math, and the marketplace are all built and inspectable (read-only repo on
request). The regulatory piece is the part we're explicitly *asking the
partner for* — we're not pretending to have solved it ourselves.

**Q: What custodian / broker does this require?**
Today the verification reads from Alpaca's Trading API (read-only); the
post-license managed-SMA mirroring is planned on the Alpaca Broker API. A
partner already comfortable with Alpaca is the lowest-integration-risk path;
a custody-agnostic partner is fine but adds an integration step. Multi-broker
is a documented post-launch item, not a launch dependency.

---

## 7. Process notes (how to actually run this)

- **Sequence:** finalize the live shortlist (Section 3 sourcing tools) →
  fill the deck's traction slide with *real* numbers → personalize each
  email's "[Firm] stood out because…" line → send in small batches → log
  every contact (date, firm, person, status) so we never double-send or
  misrepresent prior contact. We have logged no contacts as of 2026-05-30.
- **Diligence we should expect to provide:** company entity/cap structure,
  the read-only repo, the verification white-explainer, the simulated
  fee-calculation methodology, and our written pre-launch posture
  (regulatory.md). Have these ready before the first call.
- **What we will not do to win a partner:** overstate traction, imply we're
  already operating, claim a custodian/firm relationship we don't have, or
  agree to any structure that puts tim in custody of client funds. Walk
  away from a partner who requires any of those.
- **Counsel gate:** no agreement is signed without securities counsel
  review on our side (regulatory.md's closing note). Say so out loud — it
  reads as competence, not weakness, to a CCO.

---

## Items needing human verification before anything is sent

1. **Every named firm in Section 3** — confirm current offering, custody
   model, performance-fee comfort, willingness to supervise unlicensed
   strategy providers, and that they have a CCO. Names are illustrative
   reference points only; treat each as unverified until checked against
   IAPD / the firm's live materials.
2. **The actual shortlist of 5–10** — must be *built* from the Section 3
   sourcing tools (IAPD / Form ADV full-text search, Alpaca partner /
   broker-API directory, warm intros). This document gives the criteria and the
   categories, not a contact sheet — deliberately, because a real contact
   sheet requires live verification we will not fabricate.
3. **Traction slide + email/demo links** — fill with real, current numbers
   and working URLs before sending; ship the "pre-launch, product live"
   framing if the numbers aren't there yet.
4. **Regulatory specifics** — the qualified-client / Rule 205-3 point, the
   sub-advisor-vs-model-provider structuring, and the liability/indemnity
   language are summarized here for orientation and **must be confirmed by
   counsel** before they appear in any signed document.
5. **Personalization lines** — the "[Firm] stood out because…" reason in
   each email must be specific and *true*; never send the template with the
   bracket unfilled or with an invented reason.
