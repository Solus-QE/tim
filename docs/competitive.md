# tim — Competitive landscape

Last verified: 2026-05-25 via web search. We'll re-verify before YC
application.

## TL;DR

The exact concept — open US marketplace connecting individual algorithmic
traders to accredited investors via SMAs, with cryptographic track-record
verification and a performance-fee model — does not exist.

There are adjacent products. None are direct competitors:

| Platform | What it does | Why it isn't us |
|---|---|---|
| Darwinex | UK platform that does exactly this | Not US-regulated. Cannot serve US traders or investors. |
| Interactive Advisors (Covestor) | US, SEC-registered, IBKR subsidiary | Requires every PM to themselves be an RIA. Curated, not open. Fee-mostly. ~68 portfolios total. |
| Collective2 | US signal-subscription marketplace | Flat monthly subscriptions, no profit share. Investors copy manually. No cryptographic verification. |
| Tradetron | India-focused strategy marketplace | Not SEC-registered. Subscription-based. |
| Numerai | Crowdsourced hedge fund | Data scientists submit models; no individual trader relationship. |
| eToro | International social/copy broker | Not licensed for profit-sharing capital allocation in US. CFD/crypto focus. |

## What our positioning ends up being

"Interactive Advisors solved the technology of mirror execution at retail
scale, but the model is closed: every portfolio manager must be a
licensed RIA, which excludes the individual quant with a $50K account
and a real edge. Darwinex proved the open marketplace model works at
scale, but cannot legally serve US capital. We're combining the two:
open marketplace under a sub-advisor RIA umbrella, with cryptographic
verification that neither has."

The "they exist, here's why they aren't us" answer is the most important
slide in any YC deck. Lead with it.

## Why this gap has persisted

For 15+ years. Reasons:

1. **Regulatory complexity.** SMAs, sub-advisor structure, Series 65,
   state-level filings — building it solo is daunting. This is what we
   automate.
2. **Trust technology didn't exist.** Cryptographic timestamping at
   public-blockchain scale only became cheap and reliable in the last
   few years. Before that, "verified track record" meant "we promise."
3. **The IBKR Family Advisor product is recent.** The institutional
   infrastructure for SMA-style mirroring at retail scale is younger
   than people realize.
4. **Existing players are the wrong size.** A hedge fund doesn't build
   this because it'd cannibalize their fee structure. A retail broker
   doesn't build it because they don't have RIA appetite. It needed an
   outsider.

## Where we're vulnerable

- **Darwinex enters the US.** They could acquire an RIA shell or charter
  one. They haven't in 14 years, but it's not impossible. Mitigation:
  first-mover network effect, US-specific compliance integration, and
  the cryptographic-verification moat (they'd have to build it from
  zero).
- **Interactive Advisors opens to non-RIA managers.** Structurally
  difficult for them — they're an IBKR subsidiary, conservative culture.
  Possible mitigation: lock in trader-side network effects with verified
  track records before they pivot.
- **YC funds a competing team.** Real risk. The "talent and capital meet
  outside hedge funds" thesis is going to be in YC's RFS one of these
  years. Mitigation: be first with real users and a partial moat.

## Sources

- [Darwinex Review 2026 (arincen)](https://en.arincen.com/companies/Darwinex)
- [Collective2 Copy Trading](https://trade.collective2.com/copy-trading)
- [Interactive Advisors](https://interactiveadvisors.com/)
- [Interactive Advisors FAQ](https://interactiveadvisors.com/faq)
- [Tradetron Marketplace](https://tradetron.tech/market-place)
- [TradersPost vs Collective2](https://traderspost.io/compare/traderspost-vs-collective2)
- [SEC Information About RIAs](https://www.sec.gov/data-research/sec-markets-data/information-about-registered-investment-advisers-exempt-reporting-advisers)
- [IBKR Family Advisor Account](https://www.interactivebrokers.com/campus/glossary-terms/family-advisor-account/)
