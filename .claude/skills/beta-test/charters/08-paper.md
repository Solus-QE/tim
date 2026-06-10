# Charter 08: Paper trading (desk + investor mirror)

Area id: `paper`
Depends on: an approved trader desk is ideal but NOT required — this charter
is self-contained using two fresh accounts; the trader side works even while
the trader is pending (the desk is the trader's own surface). If the
beta trader from charter 06 exists, reuse it; otherwise create
`beta-paper-trader-1@test.local` (trader, complete onboarding per charter
06) and `beta-paper-investor-1@test.local` (investor, complete onboarding
per charter 05).

## Purpose

The clearly-labeled PAPER mirror of the post-license mechanic: a trader
places paper orders on their desk; every investor with an open paper mirror
receives proportionally scaled fills; positions/cash/equity are derived from
the fill ledger, never stored. On the mock backend a fill happens at a
deterministic simulated mark with zero external setup.

## Prerequisites

- One trader account (desk) and one investor account, both signed in at the
  appropriate steps (the browser holds one session at a time; switch by
  signing out/in).
- `ALPACA_BACKEND=mock`.

## Steps

1. Sign in as the trader; navigate to `/dashboard/paper`; take_snapshot.
   Expect: the trader desk — order entry (symbol, side, quantity),
   positions/fills tables, equity figure, and prominent PAPER labeling.
2. Place a paper order: buy 10 AAPL.
   Expect: a fill at a deterministic simulated mark appears in the fills
   table; positions update to 10 AAPL; cash decreases by qty x price;
   equity stays coherent (cash + position value).
3. Place a second order: buy 5 MSFT. Then sell 4 AAPL.
   Expect: fills appear; the AAPL sell books realized PnL; derived numbers
   stay coherent. Record the three fill prices.
4. Note the trader's slug, sign out. Sign in as the investor.
5. Navigate to `/t/<trader-slug>` and use the "Mirror in paper" CTA (if the
   trader is pending and has no public profile, use the paper hub
   `/dashboard/paper` to open a mirror if offered; if neither surface
   offers it for a pending trader, fall back to mirroring `demo-quantflow`
   and record that).
   Expect: an investor paper mirror account opens with a chosen allocation.
6. Navigate to `/dashboard/paper/<trader-slug>`; take_snapshot.
   Expect: the mirror was SEEDED with the desk's prior fills scaled by the
   allocation ratio — the investor's positions are exactly
   `desk x ratio` (10-4=6 AAPL and 5 MSFT, scaled), at the same prices.
   Spot-check one scaled quantity and record the math.
7. Sign out; sign in as the trader; place one more order (buy 3 AAPL).
8. Sign out; sign in as the investor; reload the mirror page.
   Expect: a new scaled fill arrived with the same ratio and the same fill
   price as the desk fill (Phase 1 models no slippage); derived equity
   updates.
9. Check both surfaces for equity-curve charts (Phase 3 shipped them).
   Expect: a per-account equity curve renders on desk and mirror.
10. Confirm PAPER labeling is unmissable on every paper surface, and that
    no copy anywhere suggests real money is moving.
11. Sign out.

## Record

- Screenshots after steps 1, 3, 6, 8 (`paper-1.png` etc.).
- The scaling spot-check (step 6) and fill prices (step 3) in detail.
- Console messages after steps 2 and 8.
- Any 4xx/5xx from `/api/paper/*`.

## Known gotchas

- Mock fills use a deterministic mark per (symbol, time-ish inputs) — two
  different orders at different moments can fill at different prices; the
  invariant to test is mirror price == desk price for the SAME origin fill,
  and quantity ratio constant across all fills.
- The investor mirror is the active paper subscription — there is no
  separate subscribe entity to look for.
- `live` backend order placement is refused by design; do not attempt to
  change `ALPACA_BACKEND`.
