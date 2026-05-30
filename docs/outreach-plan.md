# tim — Community outreach + waitlist-conversion plan (Phase 4)

Last updated: 2026-05-30. Owner: founders. This is the operating plan for
the Phase 4 outreach slice from
[`roadmap.md`](roadmap.md) (line ~127): **target 30 verified traders + 50
verified investors with non-binding LOIs**, inside the legal limits in
[`regulatory.md`](regulatory.md).

> **Read [`regulatory.md`](regulatory.md) before using anything here.** It
> is a hard constraint, not a guideline. Every message below was written to
> stay inside it. If you edit the copy, re-check it against that doc. When in
> doubt, the item is flagged **[counsel-review]** and must not ship until a
> securities lawyer signs off.

## The one-paragraph summary

We are pre-license. We can build, verify, onboard, KYC, run a waitlist, and
collect **non-binding** letters of intent — and that is all this plan does.
We do **not** solicit capital, quote returns, promise allocations, or call
ourselves an adviser. The trader side leads with the verification tech (a
real, novel hook that needs no regulatory caveats). The investor side leads
with "transparent, verified, accredited-only waitlist for an algo-allocation
marketplace that is not yet live" and says nothing more than that. The funnel
is the one already built in the product: waitlist email → onboarding →
express interest → request LOI → sign LOI. We measure conversion at every
step.

---

## 1. What we are allowed to say (the compliance spine)

This governs every channel and every word below. Pulled directly from
[`regulatory.md`](regulatory.md) and the live `/legal/regulatory` page.

**We MAY:**
- Describe the product, the vision, and the pre-launch status truthfully.
- Say we are building verification + a marketplace and are not yet live.
- Invite traders to onboard and have their **real** track record verified.
- Invite accredited investors to join a waitlist and KYC-verify.
- Collect **non-binding** letters of intent that state, on their face, that
  they are non-binding and that no money moves.
- Show the demo trader, **always** labeled as synthetic demo data.

**We MUST NOT:**
- Accept or custody anyone's money, or request transfer authority.
- Execute, or offer to execute, any trade for anyone.
- Charge any fee for advice.
- Represent that we are a registered adviser (we are not).
- Present synthetic/demo performance as if it were real.
- Use general-solicitation language that markets a securities offering.
  Pre-license there is no offering — so we never describe one. We market
  *the platform and the waitlist*, not an investment.
- Quote, imply, or "illustrate" returns an investor would earn. No
  guaranteed-return language, no "X%/yr," no back-tested promise.
- Imply scarcity or urgency that isn't literally true ("only 3 spots left").

**Investor-side bright line.** Because the eventual offering is intended to
run under **Rule 506(c)** (accredited-only, with verification), we keep the
investor funnel accredited-gated from first touch and we tell every investor
that **formal third-party accredited verification (Parallel Markets or
equivalent) is required before any real allocation.** The waitlist self-
attestation is a pre-filter, not the verification. This mirrors clause 5 of
the live LOI.

**[counsel-review] items collected up front** (do not ship these until a
securities lawyer reviews — see §8 for the full list):
1. Any paid advertising targeting investors (even "join the waitlist").
2. The investor-side cold email and the investor X copy (general-solicitation
   exposure is highest here).
3. The two LOI templates in §7 (the live in-app LOI is already counsel-
   adjacent; these out-of-product copies must match it and be blessed).
4. Whether we may publish aggregate stated-interest dollar totals externally
   (e.g. in the YC deck or on the site).

---

## 2. Funnel model + the math

The product funnel (already built — see
[`codebase-map.md`](codebase-map.md), the `AllocationIntent` lifecycle):

```
Waitlist email (EmailSubscription, persona=trader|investor|both)
        │
        ▼
Account + onboarding
   trader  → /dashboard/trader/onboarding (Alpaca connect, real trades verified)
   investor→ /dashboard/investor/onboarding (profile + accredited self-attest)
        │
        ▼
VERIFIED
   trader  = chain built + admin-approved out of pending_verification → verified
   investor= accredited status confirmed (self-attest now; Parallel Markets later)
        │
        ▼
Express interest      (AllocationIntent: status=interest, $10K min)
        │
        ▼
Request LOI           (status=loi_requested)
        │
        ▼
Sign LOI              (status=loi_signed)  ← the headline Phase-4 metric
```

The **metric to track at each step** is the count and the step-to-step
conversion rate. The single number that matters for the YC application is
**signed LOIs** (traders) and **verified investors with a signed allocation-
interest LOI**.

### Trader funnel math (target: 30 verified traders)

Conservative assumed rates for a verification-led, niche-quant audience:

| Step | Rate | Needed to clear |
|---|---|---|
| Qualified click → waitlist email | 25% | — |
| Waitlist → starts onboarding | 55% | — |
| Starts → completes Alpaca connect + chain builds | 60% | — |
| Completes → admin-verified | 85% | **= 30 verified** |
| Verified → signs trader LOI | 70% | ≈ 21 trader LOIs |

Back-solving for 30 verified traders:

- Verified 30 ← completed onboarding 36 (÷0.85)
- Completed 36 ← started 60 (÷0.60)
- Started 60 ← waitlist emails 109 (÷0.55)
- Waitlist 109 ← qualified clicks 436 (÷0.25)

**So: ~440 qualified trader clicks → ~110 trader signups → 30 verified.**
That is reachable from the channels in §3 over 12 weeks without spam: a
single well-received EliteTrader / r/algotrading post that leads with the
hash-chain verification can do 3–10k impressions; we need a few of those plus
sustained 1:1 outreach. Headroom is built in — the rates above are
deliberately pessimistic.

### Investor funnel math (target: 50 verified investors + LOIs)

Accredited investors are rarer and the legal copy is more constrained, so the
top of funnel is wider per conversion:

| Step | Rate | Needed to clear |
|---|---|---|
| Qualified click → waitlist email | 15% | — |
| Waitlist → claims accredited + onboards | 45% | — |
| Onboards → accredited-verified | 75% | **= 50 verified** |
| Verified → expresses interest in ≥1 trader | 80% | ≈ 53 with interest |
| Expresses interest → signs allocation-interest LOI | 65% | ≈ 35 signed LOIs |

Back-solving for 50 verified investors:

- Verified 50 ← onboarded 67 (÷0.75)
- Onboarded 67 ← waitlist 149 (÷0.45)
- Waitlist 149 ← qualified clicks ~990 (÷0.15)

**So: ~1,000 qualified accredited clicks → ~150 investor signups → 50
verified → ~35 signed LOIs.** Investors are reached through warmer,
lower-volume channels (founder network, angel/RIA intros, accredited
communities), so "qualified clicks" here is a smaller, hand-curated audience,
not paid reach. We will likely hit the 50-verified target before the
35-LOI target; the roadmap line says "50 verified investors **with** LOIs,"
so the binding goal is signed LOIs and we should over-recruit verified
investors to clear it.

> **Honest caveat for ourselves:** these rates are estimates with no prior
> tim data behind them. Week 1–2 exists precisely to measure the real
> top-of-funnel conversion and re-forecast. Treat the table as a hypothesis.

---

## 3. Trader-acquisition plan (channels)

**The universal trader rule:** lead with the verification technology, never
with "make money managing capital." The hook is *"cryptographically verify
your live Alpaca track record — anyone can re-hash it and confirm it's
untampered."* That is true today, needs zero regulatory caveat, and is the
thing nobody else does. The capital-marketplace upside is the second
sentence, always framed as pre-launch.

**The universal anti-spam rule:** participate before posting. No drive-by
links. One substantive post or comment per community, authored by a founder
under a real identity, that would be useful even if tim didn't exist. Honor
each forum's self-promotion rules (most quant subs require a flair/approval
or a "I built this" disclosure — we always disclose we're the builders).

| # | Channel | Where exactly | Angle / message | Rule / caution |
|---|---|---|---|---|
| T1 | **r/algotrading** (Reddit) | Subreddit + its weekly threads | "I built a free way to cryptographically verify your live track record. Feedback?" Lead with the `/verify` page, the hash chain, the OpenTimestamps anchor. | Read the self-promo rules; post as builder, disclose. No marketplace hard-sell. Engage every comment. |
| T2 | **r/quant, r/quantfinance** | Subreddits | More technical: the canonical-repr + SHA-256 chain + Merkle root design. Invite teardown of the crypto. | Academic/skeptical crowd. Bring the design doc, not the pitch. Verification only. |
| T3 | **EliteTrader** | Automated Trading + Journals forums | "Verified track-record journals" — offer the verify page as a way to make a public journal tamper-evident. | Established forum, low tolerance for ads. Contribute to journals first. Founder identity. |
| T4 | **QuantConnect community** (Quantopian diaspora) | Forum + Discord | These users already have systematic strategies and Alpaca/paper accounts. "Take your QC-backtested edge to a verified live track record." | They live in code. Offer the API/verification angle; no capital talk until they ask. |
| T5 | **Alpaca user communities** | r/alpacamarkets, Alpaca-focused Discords/Slack, Alpaca API developer groups | Native fit: onboarding **is** Alpaca-only. "Connect Alpaca read-only, get a verifiable public profile." Emphasize read-only API keys, no order placement. | Stress we never trade their account. Security-first framing. |
| T6 | **Quant/algo Discords** | QuantConnect, "Algorithmic Trading," EpChan-adjacent, prop-firm-alternative servers | Conversational. Drop the verify demo when relevant, answer questions, DM interested traders (§6 DM script). | Per-server rules vary; ask mods before posting a link. No mass DM. |
| T7 | **X/Twitter quant circle** | Replies + threads with #quant / fintwit accounts; the systematic-trading subculture | A short thread: the verification problem ("prove a track record without trusting a screenshot") → the chain → the demo link. | Public, archived forever. Conservative tone (§5). No returns talk. |
| T8 | **University quant clubs** | MIT/CMU/UChicago/Berkeley/Waterloo trading & quant societies; QuantNet | Email the club officers: offer a verified-track-record tool for members' paper/live strategies + a founder talk. | Student accounts may not be accredited investors and may not have a real edge yet — recruit as **traders**, not investors. |
| T9 | **Prop-firm / funded-trader communities** | FTMO-style and futures prop Discords/forums | "You passed a challenge — now own a portable, verifiable track record that isn't locked to one prop firm." | These users want capital; keep the marketplace framed as pre-launch waitlist, not an offer. |
| T10 | **Founder warm network** | Direct intros to known profitable algo traders | Personal ask: "be one of the first 30 verified traders; help us shape onboarding." | Highest-conversion, lowest-volume. Start here in week 1. |

**Why this reaches 30.** T1–T3 + T7 produce the broad top-of-funnel
(impressions → ~440 qualified clicks). T4–T6, T9 produce
higher-intent traders who already run systematic strategies on Alpaca. T8 and
T10 are the hand-recruited core that converts at the top of the rate table.
We do not need all ten firing; two strong forum posts plus sustained
1:1 outreach clears the math.

---

## 4. Investor-acquisition plan (channels)

**The universal investor rule:** we are recruiting to a **waitlist for a
not-yet-live, accredited-only platform**, and we say exactly that. We never
describe a return, an offering, a security, or an allocation that will
happen. The value proposition we *may* state: "transparent, cryptographically
verified track records for individual algo traders, accredited-only, US,
launching post-license — join the waitlist." Anything beyond that is
**[counsel-review]**.

**The accredited gate is first-touch, not last-mile.** Every investor channel
states accredited-only up front. The in-app flow self-attests now and tells
them third-party verification (Parallel Markets) is required before any real
allocation. We never imply the self-attestation is sufficient for a real
allocation.

| # | Channel | Where exactly | What we MAY say | Rule / caution |
|---|---|---|---|---|
| I1 | **Founder + advisor warm network** | Direct intros to accredited angels, operators, fund people | Full conversation is fine 1:1: vision, pre-launch status, "join the waitlist, sign a non-binding LOI to help us prioritize." | Best channel pre-license. Document accredited status claim at signup. |
| I2 | **Angel / startup-investor communities** | Relevant angel groups, operator-angel Slacks, alumni-angel lists (where self-promo is permitted) | "Pre-launch accredited-only waitlist for a verified algo-trading marketplace." Vision + status, no offering. | Many of these members are accredited. Respect group rules; some forbid deal promotion — share as a *product*, not a deal. **[counsel-review]** the exact post. |
| I3 | **RIA / wealth-advisor outreach** | The 5–10 RIAs already targeted for the umbrella partnership (roadmap line ~130) | Dual-purpose: umbrella partner AND a channel to their accredited clients post-partnership. Intro deck + the competitive matrix. | This is a B2B partnership motion, not retail solicitation. Keep it that way. |
| I4 | **Accredited-investor communities** | Communities explicitly for accredited/qualified investors interested in alternatives | Waitlist + verification story. Accreditation is the price of entry, which fits the audience. | Confirm the venue allows it. No return claims. **[counsel-review]** before first post. |
| I5 | **"Algo curious" HNW on X/LinkedIn** | Fintwit followers of the systematic-trading accounts; LinkedIn fintech/alt-investing circles | Educational: "the talent-and-capital gap" thesis + "we verify the track record" + waitlist. Self-identify accredited at signup. | Public + archived → strictest tone. No targeting by wealth that implies an offering. **[counsel-review]** the post. |
| I6 | **Inbound from trader side** | Traders we onboard who personally know accredited backers | Ask onboarded traders to refer accredited investors who already trust them. | Warmest investor intro there is. The trader vouches; we verify accreditation. |
| I7 | **Content / SEO inbound** | The existing `/how-it-works`, `/legal/regulatory`, blog posts on verification | Let interested accredited investors find us and self-select into the waitlist. | Passive, compliant, low-volume. Pairs with the YC-application traffic bump. |

**Why this reaches 50.** I1, I3, and I6 are the workhorses — warm, high-trust,
naturally accredited. I2, I4, I5 widen the top of funnel but carry the most
solicitation risk and are gated behind counsel review. Because investors
convert from a smaller, hand-curated pool (not paid reach), the ~1,000
"qualified clicks" are concentrated, high-intent introductions. We
over-recruit verified investors so the binding goal — signed LOIs — clears.

---

## 5. Messaging kit

Conservative, honest, no hype, no guaranteed-return language, no emojis.
Every investor-facing variant is **[counsel-review]** before first external
use. Trader-facing verification copy needs no securities review (it markets
software, not an investment) but still must not over-promise the marketplace.

### Trader-side

**T-A · Forum post (r/algotrading / EliteTrader)**
> I'm a founder building tim, and we made a free tool to cryptographically
> verify a live trading track record. You connect Alpaca
> read-only, and we hash every execution into a tamper-evident chain anchored
> to Bitcoin via OpenTimestamps. Anyone can re-hash the trades on your public
> profile and confirm nothing was edited — no trusting a screenshot. We're
> pre-launch and would genuinely value a teardown of the verification design.
> Demo + the verify page: [link]. (We're the builders; happy to answer
> anything.)

**T-B · Direct message (Discord / X)**
> Saw your systematic-trading posts — wanted to share something we built. tim
> verifies a live Alpaca track record cryptographically (read-only connection,
> we never place orders). The result is a public profile anyone can
> independently re-verify. We're pre-launch and looking for early traders to
> pressure-test onboarding. No cost, no catch. Want the demo link?

**T-C · X/Twitter post**
> Proving a trading track record usually means "trust my screenshot."
> We built the opposite: connect Alpaca read-only, every fill gets hashed into
> a chain anchored to Bitcoin, and anyone can re-verify it. Pre-launch.
> Teardown welcome: [link]

**T-D · Short email (warm intro to a known trader)**
> Subject: verified track record for your strategy (pre-launch, free)
>
> Hi [name] — I'm building tim, a US platform for profitable algo traders.
> Before any of the capital side (which is gated on us getting licensed),
> the part that works today: we cryptographically verify your live Alpaca
> record so it's independently provable, not just a screenshot. I'd love to
> have you as one of our first verified traders and get your read on the
> onboarding. Connection is read-only; we never touch orders. 15 minutes?
> Demo: [link].

### Investor-side — **[counsel-review]** all four

**I-A · Forum / community post (where self-promo is allowed, accredited venue)**
> I'm a founder building tim. We're creating a US marketplace where
> accredited investors can browse individual algorithmic traders whose live
> track records are cryptographically verified — not screenshots, actual
> tamper-evident chains. We are pre-launch and not yet a registered adviser,
> so nothing is live and no capital moves; this is a waitlist to shape the
> product. Accredited-only. If that's interesting, the waitlist and the
> verification explainer are here: [link].

**I-B · Direct message / warm intro**
> We're building an accredited-only US platform for backing individual algo
> traders whose track records are cryptographically verified. It's
> pre-launch — we're not an RIA yet and no money moves; right now it's a
> waitlist plus an optional non-binding letter of intent that just helps us
> prioritize which traders to onboard. Would you want the waitlist link?

**I-C · X/Twitter post (educational, no offering)**
> Profitable individual quants can't legally manage outside capital without a
> hedge fund or an RIA license. Accredited investors who want that exposure
> are stuck with 2-and-20. We're building the verified, accredited-only
> marketplace in between — pre-launch, not yet licensed, nothing live.
> Waitlist: [link]

**I-D · Short email (warm accredited intro)**
> Subject: pre-launch waitlist — verified algo-trading marketplace (accredited)
>
> Hi [name] — quick one. I'm building tim: a US, accredited-only marketplace
> for backing individual algorithmic traders, where every track record is
> cryptographically verified rather than self-reported. Important framing:
> we are pre-launch and not a registered investment adviser, so nothing is
> live, no capital moves, and this is not an offer to invest. It's a waitlist,
> with an optional non-binding letter of intent that only helps us prioritize
> trader onboarding — you can withdraw it any time. If you'd like the link and
> the verification explainer, I'll send them over.

**Phrases that are banned in every investor message** (keep this list next to
the drafts): "returns," "X% per year," "guaranteed," "risk-free," "you'll
earn," "limited spots," "closing soon," "registered adviser," "we manage your
money," any specific dollar outcome, any back-test framed as a promise.

---

## 6. Outreach mechanics (DM + 1:1 cadence)

- **Identity:** all outreach under a real founder name and face. No
  sockpuppets, no astroturfing, no fake testimonials or invented user counts.
- **Volume caps (anti-spam, anti-ban):** personalized 1:1 only. Soft cap of
  ~15–20 trader DMs/day and ~5–10 investor intros/day, each referencing
  something specific about the recipient. No copy-paste blasts.
- **Disclosure:** always state we're the builders. On every forum, follow its
  self-promotion rule (flair, mod approval, "I made this" tag).
- **Track-record honesty:** the demo trader is labeled DEMO everywhere; we
  never show it as a real trader to make the product look bigger.
- **Scarcity:** none, unless literally true. "First 30 verified traders" is
  fine because it's a real cohort goal; "only 3 left" is not.

---

## 7. LOI templates (copy only — not code)

These mirror the **live in-app LOI** at
`apps/web/src/app/loi/[id]/page.tsx` (six clauses) and the express-interest
flow. They exist so we can share the wording outside the app (e.g. a PDF a
warm intro asks to read first). **The in-app, DocuSign-backed flow remains
the system of record** — these copies must not drift from it. Both are
**[counsel-review]** before any external use.

> Bracketed fields `[like this]` are filled per signer. Nothing here is a
> contract; both letters say so on their face.

### 7.1 Trader Letter of Intent (non-binding)

> **LETTER OF INTENT — TRADER PARTICIPATION (NON-BINDING)**
>
> Delivered as of [date] by **[Trader legal name]** (the "Trader") to tim
> ("the Platform") through the tim platform.
>
> **1. Intent to participate.** The Trader intends in good faith to onboard
> as a verified trader on the Platform and, when the Platform's capital-
> allocation features become legally available in the United States, to make
> their strategy available to accredited investors through Separately Managed
> Accounts that mirror the Trader's trades.
>
> **2. Verification.** The Trader will connect Alpaca on a
> read-only basis so that the Platform can cryptographically verify the
> Trader's live track record. The Trader confirms that the connected account
> and its trade history are genuinely theirs and have not been altered. The
> Platform never places orders in, or takes control of, the Trader's account.
>
> **3. Sub-adviser structure.** The Trader understands that any future live
> management of outside capital would occur under an RIA umbrella with the
> Trader acting as a sub-adviser or investment adviser representative, subject
> to the licensing and onboarding requirements in effect at that time.
>
> **4. Performance fee.** The Trader understands that compensation, if and
> when live, would be a performance fee on net profits calculated on a high-
> watermark basis, with the Platform retaining a separately disclosed portion
> of that fee. No fee is owed or paid under this Letter.
>
> **5. Non-binding; no money moves.** This Letter creates no binding
> obligation on the Trader or the Platform. No capital is committed, moved, or
> escrowed by signing it. The Trader may withdraw at any time before live
> execution begins.
>
> **6. Pre-license platform.** The Trader acknowledges that tim is **not**
> currently a registered investment adviser, that no live trading or capital
> allocation occurs today, and that this Letter is delivered solely to gauge
> commitment and prioritize onboarding. Past performance, even fully verified,
> does not guarantee future results. Production replaces this self-attested
> signature with a DocuSign envelope satisfying the E-SIGN Act.
>
> Trader signature: ______________________  Date: __________

### 7.2 Investor Allocation-Interest Letter (non-binding)

This is the out-of-product twin of the live investor LOI (same six clauses,
same order).

> **LETTER OF INTENT — ALLOCATION INTEREST (NON-BINDING)**
>
> Delivered as of [date] by **[Investor name]** (the "Investor") to
> **[Trader display name]** (the "Trader") through the tim platform.
>
> **1. Indicated allocation.** Subject to the conditions below, the Investor
> intends in good faith to allocate up to **[$amount]** to a Separately
> Managed Account mirroring the Trader's strategy **when the Platform's
> capital-allocation features become legally available in the United States.**
>
> **2. Performance fee.** The Investor acknowledges that the Trader would
> receive **[fee%]** of net profits on a high-watermark basis, with the
> Platform taking a separately disclosed cut of that share. No fee is owed or
> paid under this Letter.
>
> **3. Non-binding.** This Letter creates no binding obligation to invest or
> to accept investment. No money is moved or escrowed by signing it. The
> Investor may withdraw interest at any time before live execution begins.
>
> **4. Verification.** The Investor has reviewed the Trader's public profile
> and understands that the Trader's historical performance is cryptographically
> chain-verified but is **not** a guarantee of future results, and that
> investments involve substantial risk of loss including loss of principal.
>
> **5. Accreditation.** The Investor represents that they are an accredited
> investor under SEC Rule 501 and acknowledges that formal third-party
> verification (Parallel Markets or equivalent) will be required before any
> actual allocation under Rule 506(c). The self-attestation in this Letter is
> a pre-filter, not that verification.
>
> **6. Pre-license platform; not an offer.** The Investor acknowledges that
> tim is **not** currently a registered investment adviser, that this Letter
> is **not** an offer to sell or a solicitation to buy any security, and that
> it is delivered solely to gauge demand and prioritize trader onboarding.
> Production replaces this self-attested signature with a DocuSign envelope
> satisfying the E-SIGN Act.
>
> Investor signature: ______________________  Date: __________

---

## 8. 12-week cadence + weekly targets

Phase 4 window: **2026-06-01 → 2026-08-23** (12 weeks from today,
2026-05-30). Weekly targets are cumulative-by-intent but listed as
**per-week adds**. The tracked metric is the funnel count at each stage;
the north-star pair is **verified traders** and **signed investor LOIs**.

Cumulative goals: **30 verified traders, 50 verified investors, ~21 trader
LOIs, ~35 investor LOIs** by week 12.

| Week | Dates | Focus | Trader adds (target) | Investor adds (target) | Primary metric checkpoint |
|---|---|---|---|---|---|
| 1 | Jun 01–07 | Warm network only (T10, I1). Instrument the funnel; baseline real conversion. | 3 verified | 4 verified | Funnel events firing end-to-end |
| 2 | Jun 08–14 | First forum posts (T1, T3). RIA list drafted (I3). Re-forecast from wk-1 data. | 3 verified | 4 verified | Click→waitlist rate measured |
| 3 | Jun 15–21 | r/quant + QuantConnect (T2, T4). Investor warm intros ramp (I1, I6). | 3 verified | 4 verified | Waitlist→onboard rate |
| 4 | Jun 22–28 | Alpaca communities (T5). RIA intro decks sent (I3). **[counsel-review] gate**: clear investor copy I-A…I-D before any public investor post. | 3 verified | 5 verified | Onboard→verified rate; **counsel sign-off logged** |
| 5 | Jun 29–Jul 05 | X threads (T7) + Discords (T6). First (approved) public investor posts (I2/I5). | 3 verified | 5 verified | First trader LOIs signed |
| 6 | Jul 06–12 | Prop-firm / funded communities (T9). Accredited communities (I4, if cleared). Mid-window review. | 3 verified | 5 verified | **Mid-point: ~15 verified traders, ~25 verified investors** |
| 7 | Jul 13–19 | University clubs (T8) outreach + talks booked. Trader→investor referrals (I6). | 2 verified | 4 verified | Verified→interest→LOI rates |
| 8 | Jul 20–26 | Double down on the two best-performing channels (drop the worst). | 2 verified | 4 verified | Channel ROI ranked |
| 9 | Jul 27–Aug 02 | LOI push: convert standing "interest" intents to signed LOIs (both sides). | 2 verified | 4 verified | LOI conversion rate |
| 10 | Aug 03–09 | Content/SEO inbound (I7) live; YC-application traffic bump captured. | 2 verified | 4 verified | Inbound share of signups |
| 11 | Aug 10–16 | Fill gaps vs. target; targeted re-outreach to warm-but-unconverted. | 2 verified | 4 verified | Gap-to-goal burndown |
| 12 | Aug 17–23 | Close out; freeze numbers for the YC application; anonymized LOI totals. | 2 verified | 3 verified | **Final: 30 verified traders, 50 verified investors, LOIs counted** |
| — | totals | — | **30 verified** | **50 verified** | ≈21 + ≈35 signed LOIs |

**Weekly operating ritual (every Monday):**
1. Pull the funnel counts (waitlist → onboarded → verified → interest →
   loi_requested → loi_signed), per persona.
2. Compute step-to-step conversion; compare to the §2 forecast; re-forecast.
3. Rank channels by qualified-signups-per-hour; cut the bottom one, double
   the top one.
4. Confirm no message shipped outside the §1 limits; log any new copy sent
   through the **[counsel-review]** gate before it goes public.

**Metrics dashboard fields (what to actually log):**
`week, persona, channel, impressions, qualified_clicks, waitlist_signups,
onboard_starts, verified, intents_expressed, loi_requested, loi_signed,
stated_interest_usd_total`. The last field is internal-only and is
**[counsel-review]** before any external publication.

---

## 9. Counsel-review queue (consolidated)

Everything that touches investor solicitation or money waits for a securities
lawyer. Do not ship these until reviewed:

1. **Investor-side copy** I-A, I-B, I-C, I-D (§5) — highest general-
   solicitation exposure.
2. **Any paid promotion** of the investor waitlist (§1).
3. **Both LOI templates** (§7) for external (non-DocuSign) use.
4. **Publishing aggregate stated-interest dollar totals** externally (§8
   dashboard field; also the YC deck's "$Z in stated allocation interest"
   line in [`yc-pitch.md`](yc-pitch.md)).
5. **Accredited-community posts** I2/I4/I5 (§4) — venue-by-venue, because some
   venues' norms turn an ordinary post into a deal solicitation.
6. **The accredited self-attestation wording** at investor onboarding, to
   confirm it's defensible as a pre-filter and clearly not a substitute for
   Rule 506(c) verification.

Trader-side verification copy (T-A…T-D, §5) markets software, not a security,
and does not require securities review — but should still be sanity-checked
so it never over-promises the (pre-launch) capital marketplace.

---

## 10. What this plan explicitly will not do

Consistent with [`CLAUDE.md`](../CLAUDE.md)'s "push back" list and
[`regulatory.md`](regulatory.md):

- No "guaranteed returns," illustrative return figures, or back-tests framed
  as promises — anywhere, to anyone.
- No general solicitation of a securities offering. There is no offering
  pre-license; we never describe one. We market the platform and the
  waitlist.
- No fake scarcity, fake testimonials, astroturfing, or invented user/AUM
  numbers. Trust is the product.
- No money-movement, custody, or transfer-authority asks. LOIs are
  non-binding and say so on their face.
- No presenting demo data as real. The demo trader stays labeled DEMO.
- No auto-verifying onboarded traders to inflate the count — admin approval
  out of `pending_verification` stays.
