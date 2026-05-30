# tim — YC pitch (draft)

Last updated: 2026-05-25. This is iteration zero. Refine before the
application deadline.

## One-paragraph version (the YC app box)

We're building the US platform that lets any talented algorithmic trader
legally manage outside capital without starting a hedge fund or getting
an RIA license. Traders connect Alpaca; we verify their
live track record cryptographically. Accredited investors browse
verified profiles and allocate capital that stays in their own
brokerage. Trades mirror in real time. Performance fees only, calculated
on a high-watermark basis. Traders operate as sub-advisors under our
RIA umbrella, so they don't need their own license. Darwinex proved the
model with $432M allocated in Europe over 14 years. Nobody has built the
US version. We are.

## The 30-second pitch (verbal)

> Profitable algo traders can't manage outside capital without
> $200K of legal work to launch a hedge fund or years to get a Series 65.
> Accredited investors who want algo exposure are stuck with 2-and-20
> hedge funds. tim fixes this with a marketplace where individual
> traders operate as sub-advisors under our RIA umbrella, accredited
> investors keep their money in their own brokerage account, and trades
> mirror automatically in real time. Performance fees only. Darwinex
> proved the model in Europe with half a billion in allocated capital;
> nobody has built the US version.

## The five-minute pitch (deck flow)

1. **The slide YC actually wants.** "Darwinex did this in Europe with
   $432M in allocated capital. Nobody has done it in the US. We are."
2. **The talent-capital gap.** Traders' three impossible options.
   Investors' two equally bad ones. A table.
3. **What the product is.** Three screenshots: a verified profile, the
   marketplace, the verify page showing the hash chain.
4. **What makes it possible now.** Cryptographic anchoring at retail
   scale (didn't exist 5 years ago). Programmatic brokerage APIs for
   SMA mirroring (e.g. the Alpaca Broker API) at retail scale (didn't
   exist 10 years ago). Parallel Markets accredited verification (didn't
   exist 5 years ago). RIA sub-advisor structure (always existed but
   nobody combined them).
5. **Why us.** Two technical founders. Quant + CS. We can build the
   trade engine, the verification crypto, and the marketplace UI —
   which is exactly what this needs. The "regulatory" part is real but
   solvable with one Series 65 holder or an RIA umbrella partner.
6. **Where we are.** Working verification engine. Hash chain proven in
   tests. Live trader profile page rendering verified performance.
   X traders + Y investors on the waitlist with $Z in stated allocation
   interest. (Numbers go in here as they come in.)
7. **What we want from YC.** Money, network, and the credibility to
   make the RIA umbrella conversation easy.

## Anticipated YC partner questions

**Q: Why hasn't anyone done this?**  
A: Regulatory complexity that we are systematically automating away.
Interactive Advisors built the technology but gated it to RIAs; Darwinex
built the marketplace but is offshore. The cryptographic-verification
piece is genuinely new — it didn't work at this cost/latency 5 years ago.

**Q: How big can this get?**  
A: $5.15T global hedge fund AUM. 0.1% capture = $5B AUM = ~$100M annual
revenue at our take rate. Phase 2 (institutional capital) and Phase 3
(international) compound from there.

**Q: What happens when Darwinex enters the US?**  
A: They've had 14 years. They haven't. We get there first with the
verification moat and the trader-side network.

**Q: What if the SEC changes the rules?**  
A: We're conservative on the legal model — the sub-advisor structure
under an RIA umbrella is 50+ years old. Changes that target this would
also target every wirehouse model. Not impossible but extremely
unlikely.

**Q: Who's the worst case investor outcome?**  
A: A trader on the platform manipulates positions in their own account
to harm investor accounts. Mitigation: the trader and investor accounts
hold the same positions in the same direction at the same time
proportional to allocation — manipulation that hurts an investor would
hurt the trader more.

**Q: What's the AI angle?**  
A: AI is the *user*, not the product. Talented quant teams are
increasingly building ML-driven systematic strategies. Today they're
running them on $100K personal accounts. We're the rails that let them
scale to managing real institutional-style capital. The platform itself
uses AI for fraud detection and anomaly scoring on trader behavior,
plus the Stress Lab disclosure simulator, which is shown to investors
who still decide for themselves — but the product is the rails, not the
AI. We deliberately do *not* use AI to match or steer investors toward
traders; that would create Reg BI / suitability exposure the
marketplace structure is designed to avoid.

## What to send with the application

- Link to the live waitlist site (with traffic stats by then)
- Link to the demo trader profile
- Link to the GitHub repo (read-only)
- The competitive matrix from `docs/competitive.md`
- A 1-minute founders' demo video walking through the verify page
- A list of trader and investor LOIs (anonymized counts + stated $)

## What we still need

- 30+ verified traders on the platform
- 50+ accredited investors signed up
- $5M+ in stated allocation interest via LOIs
- A signed letter of intent from one RIA umbrella partner
- One founder with Series 65 in progress (study schedule documented)
