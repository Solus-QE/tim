# tim — Founders' demo video: script + storyboard

Last updated: 2026-05-30. Phase 4 deliverable (roadmap "Founder demo
video"; yc-pitch.md "A 1-minute founders' demo video walking through the
verify page").

> **Scope of this doc.** A ~60-second voiceover script, a shot-by-shot
> storyboard, recording notes, and a 30-second alternate cut. Every
> screen referenced below was checked against the actual page components
> on 2026-05-30 — see "Routes referenced (all verified to exist)" at the
> bottom. Do **not** add a screen to the recording that isn't in that
> list without re-checking the code first.
>
> **Two honesty rules that are load-bearing on camera:**
> 1. Everything shown is the labeled **DEMO** seed. The seeded-demo strip
>    ("Seeded demo profile. Trades are synthetic; the hash chain — and
>    your ability to re-derive it — are real.") must stay visible. Never
>    say or imply the performance is real.
> 2. The mirror and the performance fee are **simulated**. Pre-license,
>    no money moves. Say "simulated" / "would have" on those beats. Never
>    imply live execution.

---

## The 60-second voiceover script

Total target: ~60s. Word counts are tuned for an unhurried ~150 wpm read
(roughly 150 words). Leave the disclaimers legible on screen; don't rush
them.

**0:00–0:08 — The gap (open on landing hero).**
> "Thousands of profitable algorithmic traders can't legally manage
> outside capital — they'd need to launch a hedge fund or spend years
> getting licensed. And accredited investors who want that exposure are
> stuck with two-and-twenty funds. tim connects the two."

**0:08–0:16 — The thesis (cut to a trader profile, KPI strip).**
> "Here's a trader on the platform. Twelve-month return, Sharpe, max
> drawdown — all computed from their real Interactive Brokers history.
> The difference is we don't ask you to trust the numbers. We let you
> verify them."

**0:16–0:30 — Walk the verify page (the core beat).**
> "This is the verify page. Every trade is hash-chained: each trade's
> hash depends on the one before it, so you can't quietly edit history.
> Here's the chain root, and the whole chain is intact. We anchor that
> root to Bitcoin with OpenTimestamps. You don't have to take our word —
> download the proof and re-hash it yourself."

**0:30–0:40 — Marketplace + the product (cut to marketplace).**
> "Every trader in the marketplace is verified the same way. Investors
> browse by return, Sharpe, or drawdown, allocate capital that stays in
> their own brokerage account, and trades mirror automatically. They pay
> a performance fee only — on a high-watermark basis."

**0:40–0:52 — Stress Lab, the 2008 moment (cut to /stress, pick 2008 GFC).**
> "And before they allocate, they can stress the strategy. This trader's
> track record is verified — but here's their behavioral policy played
> day-by-day through a simulated 2008-style crash: the drawdown it would
> have taken, and how long it would have spent recovering. One
> deterministic path you can audit. Decide accordingly."

**0:52–1:00 — The ask (cut to mirror simulation, then back to landing).**
> "Verified track records, your own account, performance fees only.
> Darwinex proved this in Europe with over four hundred million
> allocated. Nobody's built the US version. We're looking for the
> partners to help us launch."

---

## Shot-by-shot storyboard

All routes are local (`http://localhost:3000`). Slugs below use the
seeded demo personas (`demo-quantflow` as the hero; `demo-apex` is the
high-drawdown alternate for the stress beat — see recording notes).
"On-screen text/callout" is an editor overlay you add in post, not
something the page renders unless quoted.

| Time | On-screen (route + real element to highlight) | Voiceover | On-screen text / callout |
|---|---|---|---|
| 0:00–0:08 | `/` — landing hero. Headline "A capital marketplace for the algorithmic traders the hedge funds won't take." Slow push-in; let the 3-stat row (Verified traders / Chain-linked trades / Bitcoin anchors) land. | The gap: traders can't manage capital, investors stuck with 2-and-20. | Lower-third: **"tim — verified algorithmic trading, US accredited investors"** |
| 0:08–0:16 | `/t/demo-quantflow` — trader profile. Hold on the KPI strip: **12-mo return, Sharpe, Sortino, Max drawdown, Win rate, Trades**. DEMO seed strip visible at top. | Here's a trader. Return, Sharpe, drawdown — from real IBKR history. We let you verify them. | Callout box around the KPI strip: **"computed from the verified chain"**. Keep the **DEMO** strip in frame. |
| 0:16–0:22 | Same profile — scroll to the **VerificationBadge** ("Chain intact" / chain length / root hash) in the Verification section, then click **"Verify chain independently"**. | This is the verify page. Every trade is hash-chained… | Arrow pointing at the badge: **"independent re-verification →"** |
| 0:22–0:30 | `/verify/demo-quantflow` — the **"Chain intact"** status card (green): **Chain length**, the full **Root hash**, and **Timestamp anchor** row. Then scroll the **Trade list** table (#, Executed, Instrument, Side, Qty, Price, **Hash**). Hover the **"Download proof (JSON)"** button. | …here's the chain root, the chain is intact, anchored to Bitcoin via OpenTimestamps. Download the proof and re-hash it yourself. | Highlight the **Root hash** value; then a callout on the button: **"re-hash it offline"** |
| 0:30–0:40 | `/marketplace` — the grid of TraderCards; the header count "N verified algorithmic traders." Briefly click a **Sort by** pill (Sharpe / Lowest drawdown) to show ranking is live. | Every trader is verified the same way. Browse by return, Sharpe, drawdown. Capital stays in your brokerage; trades mirror. Performance fee only, high-watermark. | Callout: **"capital stays in the investor's own account"** |
| 0:40–0:46 | `/t/demo-quantflow/stress` — Stress test header. Click the **2008 Global Financial Crisis** regime pill (badge reads "historical"). Show the regime description line. | Before they allocate, they can stress the strategy. Here's their behavioral policy through a simulated 2008-style crash… | Pill highlight: **"2008 Global Financial Crisis"** |
| 0:46–0:52 | Same page — the **StressChart** (solid = "Simulated policy", dashed = "Trader's actual record"). Pan the metrics grid: **Max drawdown**, **Days in drawdown**, **Recovery**. Let the warn-box disclaimer ("Single deterministic path…") be briefly legible. | …the drawdown it would have taken, how long recovering. One deterministic path you can audit. Decide accordingly. | Callouts on **Max drawdown** and **Recovery** tiles: **"simulated, not a prediction"** |
| 0:52–0:57 | `/dashboard/mirror/demo-quantflow` (signed in, active sim subscription) — header **"Mirror dashboard · Simulation"**, the **Side-by-side equity curve** (trader vs your mirrored account vs after-fee), and the "Simulation, not execution" footer. | Verified track records, your own account, performance fees only. | Persistent corner watermark: **"SIMULATED — no money moves pre-license"** |
| 0:57–1:00 | Cut back to `/` landing hero (or the 3-stat row). | Darwinex proved it in Europe. Nobody's built the US version. We're looking for partners to launch. | End card: **"tim"** + waitlist URL / contact. |

---

## Recording notes

**Demo trader to use.**
- **Hero / primary walkthrough: `demo-quantflow`** (display name
  "QuantFlow (Demo)"). It's the most credible all-rounder — a
  discretionary-style swing strategy seeded to land a believable Sharpe
  in the ~0.8–1.5 band, 240 trades, 20% performance fee. Good numbers
  without looking too good to be true.
- **Stress beat, if you want a more dramatic 2008 drawdown:** consider
  **`demo-apex`** ("Apex Momentum (Demo)") — concentrated trend-following
  seeded for larger drawdowns and a 25% fee. It makes the 2008 recovery
  story more visceral. Trade-off: switching personas mid-video can
  confuse; simplest is to keep `demo-quantflow` throughout. Decide in the
  edit. Either way the **same regime pill** is "2008 Global Financial
  Crisis" (`regime=gfc-2008`).
- Other seeded personas exist if you need variety in the marketplace
  shot: `demo-volterra`, `demo-tortoise`, `demo-vega-edge`. All are DEMO.

**Everything on screen is DEMO seed — keep it labeled.**
- All five seeded traders carry `is_demo_seed=True`, so every profile,
  stress, and compare page renders the **DemoSeedBanner** strip:
  *"Seeded demo profile. Trades are synthetic; the hash chain — and your
  ability to re-derive it — are real."* Do **not** crop it out, and do
  **not** narrate the numbers as real returns. The honesty is the
  product; on camera it reads as confidence, not a caveat.
- The mirror dashboard and the stress page both render their own
  "Simulation, not execution" / "Behavioral simulation, not investment
  advice" language. Leave it legible for at least a beat.

**Engine-port gotcha — fix this before you hit record.**
- The verify, mirror, stress, and stress/compare panels are
  engine-backed. If the engine isn't reachable at the port `ENGINE_URL`
  names, those panels silently render their **error branch** instead of
  data: "Engine unavailable" (profile + verify), "Could not load mirror
  data" (mirror), "Stress engine unavailable" / "Simulation failed"
  (stress), "Comparison unavailable" (compare). On video that's a silent
  failure — you won't get an exception, just a sad gray box.
- Root cause (per CLAUDE.md / the `verify-engine-page` skill): `pnpm dev`
  binds the engine on **:8000**, but local `.env` points web at
  **:8765**. Reconcile them: either start the engine on the port
  `ENGINE_URL` names, or align `ENGINE_URL` to where the engine is
  actually listening. **Load `/verify/demo-quantflow` and confirm you see
  the green "Chain intact" card — not "Engine unavailable" — before
  recording anything.**
- The mirror dashboard additionally requires being **signed in** with an
  **active** ("Subscribe"d) allocation intent for that trader, or it
  renders the "You don't have an active mirror" placeholder. Set this up
  in advance: sign in, create the investor profile, express interest with
  an amount on `/t/demo-quantflow`, then Subscribe. (If staging this is
  fiddly, you can drop the live mirror shot and let the **investor-$
  overlay** + **Investor lens** lower on the stress page carry the
  "your account" idea — both are public and need no sign-in.)

**Pre-flight checklist.**
1. `docker compose -f infra/docker-compose.yml up -d` (Postgres).
2. `pnpm seed:trader -- --rebuild` (fresh, stable demo chain + anchor).
3. Start web + engine; reconcile the engine port as above.
4. Open `/verify/demo-quantflow` → expect green **Chain intact**.
5. Open `/t/demo-quantflow/stress?regime=gfc-2008` → expect the chart +
   metrics, not an error panel. (First load runs the sim; it then
   caches — pre-warm it once so the on-camera load is instant.)
6. If using the live mirror shot: sign in, subscribe `demo-quantflow`,
   open `/dashboard/mirror/demo-quantflow`.

**Browser / capture settings.**
- Chrome, clean profile, no extension chrome / no bookmarks bar.
- 1920×1080 capture. Set browser zoom to ~110–125% so KPI tiles, the root
  hash, and table text are legible at video bitrate; verify the root hash
  doesn't wrap awkwardly at your chosen zoom.
- Light theme is the design default and reads best for the financial
  tone. Hide the OS clock / notifications.
- Use smooth, slow scrolls and deliberate cursor moves; the hover states
  on the equity curve, the stress chart, and the verify table are part of
  the story — pause on a hover tooltip for a beat.

**PII / privacy.**
- All demo accounts use `*@tim.local` synthetic emails — fine to show.
- If you record while signed in as a real admin/founder account, **blur
  or avoid** the header email, any `ADMIN_EMAIL`, the `/dashboard` and
  admin surfaces, and any real waitlist entries. Prefer a throwaway
  signed-in investor account for the mirror shot.
- Don't show `.env`, terminals with secrets, or the admin queue
  (`/admin/...`) on camera.

**Pace & length.**
- The verify beat (0:16–0:30) is the heart of the pitch — give it room;
  it's the one thing no competitor has. If you must cut for time, trim
  the marketplace beat, not verify.
- Keep total under 60s for the YC slot. The 30-second cut below is the
  fallback if the long cut runs over.

---

## Alternate 30-second cut (verbal pitch compressed)

Mirrors the 30-second pitch in `docs/yc-pitch.md`, tightened to the
screens that exist. Four shots.

**0:00–0:08 — Landing hero (`/`).**
> "Profitable algo traders can't manage outside capital without launching
> a hedge fund. Accredited investors are stuck with two-and-twenty. tim
> is the marketplace that fixes both."

**0:08–0:18 — Verify page (`/verify/demo-quantflow`), "Chain intact" + root hash.**
> "Traders connect Interactive Brokers; we verify the track record
> cryptographically. Every trade is hash-chained and anchored to Bitcoin
> — anyone can re-derive it. Nobody else does this."

**0:18–0:26 — Stress page (`/t/demo-quantflow/stress`, 2008 GFC pill) + a marketplace flash.**
> "Investors browse verified profiles, stress the strategy against a
> simulated 2008 crash, then allocate capital that stays in their own
> brokerage. Trades mirror automatically. Performance fees only."

**0:26–0:30 — Back to landing.**
> "Darwinex proved it in Europe. We're building the US version."

Keep the **DEMO** strip visible and say "simulated" on the stress/mirror
beat in this cut too.

---

## Routes referenced (all verified to exist on 2026-05-30)

Checked against the actual page components — file paths in
`docs/codebase-map.md`:

- `/` — `apps/web/src/app/(marketing)/page.tsx` (hero copy, 3-stat row).
- `/t/[slug]` — `apps/web/src/app/t/[slug]/page.tsx` (KPI strip,
  VerificationBadge, equity curve, "Verify chain independently" +
  "Stress test →" links).
- `/verify/[slug]` — `apps/web/src/app/verify/[slug]/page.tsx`
  ("Chain intact" card, Chain length, Root hash, Timestamp anchor, the
  trade-list table with per-trade hashes, "Download proof (JSON)").
- `/marketplace` — `apps/web/src/app/marketplace/page.tsx` (verified-count
  header, Sort-by pills, TraderCard grid).
- `/t/[slug]/stress` — `apps/web/src/app/t/[slug]/stress/page.tsx`
  (regime pills incl. **2008 Global Financial Crisis** = `gfc-2008`,
  StressChart simulated-vs-actual, metrics incl. Max drawdown / Recovery,
  investor-$ overlay, Investor lens persona panel).
- `/dashboard/mirror/[traderSlug]` —
  `apps/web/src/app/dashboard/mirror/[traderSlug]/page.tsx`
  ("Mirror dashboard · Simulation", side-by-side equity curve, mirrored
  ledger, fee section — all simulated; requires sign-in + active intent).

Also real if you want them, not used in the cut above:
`/t/[slug]/stress/compare` (multi-regime overlay + ranked matrix),
`/leaderboard`, `/how-it-works`, `/dashboard/mirror` (mirror list).

**Accuracy correction baked into the script (do not "fix" it back).**
The Stress Lab as built renders a **single deterministic path** —
the simulated policy curve overlaid on the trader's actual record — **not
a Monte-Carlo fan chart / P10–P90 distribution.** The page copy itself
says "no Monte Carlo, no distribution, no fan chart." Earlier planning
docs (roadmap Phase 5a) describe a distributional fan chart; that is the
spec, not the shipped UI. The script therefore says "one deterministic
path you can audit," which is what's on screen. If a future build adds a
distribution view, update this line.

**Needs human review / decisions before shoot:**
- Whether to keep `demo-quantflow` throughout or switch to `demo-apex`
  for a more dramatic 2008 drawdown on the stress beat.
- Whether to stage the signed-in live mirror shot
  (`/dashboard/mirror/demo-quantflow`) or substitute the public
  investor-$ overlay on the stress page.
- Final waitlist URL / contact for the end card (not hard-coded here).
- Confirm the seeded `demo-quantflow` numbers (Sharpe, drawdown) look
  right in the current build after `--rebuild`, since the on-screen
  values are generated, not fixed in this doc.
