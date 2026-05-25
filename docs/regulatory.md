# tim — Regulatory status and plan

Last updated: 2026-05-25. This document is internal context for the team
and reviewers. Anything user-facing lives at
`apps/web/src/app/legal/regulatory/page.tsx`.

## TL;DR

We are not currently a Registered Investment Adviser. We are not currently
soliciting capital. The platform is functional for verification,
onboarding, and marketplace discovery; live trade execution and money
movement are gated on licensing. Two paths forward, pursued in parallel:
RIA umbrella partnership, or direct SEC/state registration with a hired
or co-founder Series 65 holder.

## What law actually applies

The relevant statute is the **Investment Advisers Act of 1940**. Anyone
who, for compensation, provides personalized investment advice to others
about securities, is an "investment adviser" and must either register or
qualify for an exemption.

Operating an open marketplace where individual traders generate trades
that get mirrored into other people's accounts unambiguously constitutes
investment advice. There is no creative interpretation that gets around
this. The platform must be (or operate under) an RIA.

## What's allowed in the pre-license phase

A lot, actually. Specifically:
- Building the technology.
- Onboarding traders and verifying their track records.
- Onboarding accredited investors and KYC-verifying them.
- Maintaining a waitlist.
- Collecting non-binding letters of intent that express future
  allocation interest, provided they explicitly state non-binding and
  no money changes hands.
- Demonstrating the platform with synthetic data clearly marked as such.
- Marketing the platform truthfully, including discussing the product
  vision and pre-launch status.

What's not allowed:
- Accepting any custody of, or control over, anyone else's money.
- Executing any trade on behalf of another person.
- Charging any fee for investment advice.
- Representing that we are currently a registered adviser.
- Allowing synthetic demo data to be presented as if it were real.

These constraints inform every product decision in Phase 0. The demo
trader exists, but is clearly labeled. The waitlist exists, but no
allocation is bound. The verification engine works on real or seeded
data, but no real money flows.

## Series 65

The Uniform Investment Adviser Law Examination. 130 questions,
multiple-choice. Pass = 72%. Two to three months of focused study. About
$190 to take. Administered by FINRA on behalf of NASAA, but no FINRA
member firm sponsorship is required to sit for it.

This is the bottleneck for individual founders. There are two ways to
solve it:

1. **A founder studies for and passes it.** This is the cheapest path
   but takes time.
2. **Hire or partner with someone who already holds it.** Faster but
   more expensive.

We are pursuing both. Once one founder passes the 65, we can move to
direct registration.

## Direct registration vs. umbrella partnership

| | Direct registration | Umbrella partnership |
|---|---|---|
| Time to launch | 4–8 months (state/SEC review) | 1–4 weeks |
| Setup cost | $20K–$60K (legal, ADV, compliance) | $0–$10K (negotiation) |
| Ongoing cost | $30K–$100K/yr (CCO, audits, filings) | Revenue share (5–25% typically) |
| Control | Full | Limited; partner can pull |
| Branding | "Tim Capital is an RIA" | "tim operates as a sub-advisor of [Partner RIA]" |

For YC application timing, the umbrella path likely wins. We pursue it
first and keep direct registration as the Phase 5 step once we have
revenue traction.

## State vs. SEC

Investment advisers with under $100M AUM register with the states where
they have clients. Over $100M, they register with the SEC. Pre-launch we
are not registering with anyone; at first launch we will likely be
state-level only.

## What this means for the codebase

- Every "allocate capital" CTA must be a non-binding interest expression
  pre-license. No payment flows. No transfer authority requests.
- Demo data must be visually and structurally distinct. The
  `is_demo_seed` flag exists for exactly this reason and is checked in
  the profile page.
- The verification engine and marketplace UI are not regulated
  components — they are software. We can build and ship them freely.
- We cannot represent the platform as an advisory service in copy. The
  landing page says "marketplace connecting traders with investors,"
  not "we manage your money."

## When this document is wrong

This file reflects our internal understanding, not legal advice. We are
not lawyers. Before launching anything that touches real money, we will
have engaged actual securities counsel. Treat this as orientation for
the team and reviewers — not a substitute for the lawyer call we will
inevitably need.
