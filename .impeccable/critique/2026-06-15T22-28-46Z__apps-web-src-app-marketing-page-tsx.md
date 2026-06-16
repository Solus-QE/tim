---
target: the ui and ux (marketing landing)
total_score: 33
p0_count: 0
p1_count: 1
timestamp: 2026-06-15T22-28-46Z
slug: apps-web-src-app-marketing-page-tsx
---
## Design Health Score

| # | Heuristic | Score | Key Issue |
|---|-----------|-------|-----------|
| 1 | Visibility of System Status | 3 | Pinned scroll-jack doesn't signal you're in a held section; form/demo states are good |
| 2 | Match System / Real World | 3 | Crypto jargon (hash chain, SHA-256) precedes the explanation; fine for technical readers, a barrier for a non-technical accredited investor |
| 3 | User Control and Freedom | 3 | Lenis smooth-scroll + scroll-jacked pillars reduce scroll control (reduced-motion exempt) |
| 4 | Consistency and Standards | 4 | Strong token system, coherent components, varied-but-consistent cadence |
| 5 | Error Prevention | 3 | Waitlist disables submit when empty, but `noValidate` means a malformed email round-trips to the server |
| 6 | Recognition Rather Than Recall | 4 | Text nav labels, visible options, nothing to memorize |
| 7 | Flexibility and Efficiency | 3 | Keyboard nav + skip link + persona toggle; little to accelerate on a landing |
| 8 | Aesthetic and Minimalist Design | 4 | Genuinely excellent: whitespace, one accent, real photography, controlled |
| 9 | Error Recovery | 3 | Form errors via role=alert, preserves input; server messages can be generic |
| 10 | Help and Documentation | 3 | how-it-works / contact / regulatory linked; tamper demo teaches by doing; no inline FAQ |
| **Total** | | **33/40** | **Good — solid foundation, address the conversion-IA and jargon gaps** |

## Anti-Patterns Verdict

**Not AI slop.** This is a deliberate, distinctive design — a faithful Tresmares register with real grayscale photography, a signature pinned morphing-blocks act, honest live numbers (not the SaaS hero-metric cliché), a single committed red accent, and a confident word-stack hero. The one tell from earlier passes (an eyebrow on every section) has been reduced to a deliberate cadence. A viewer asks "how was this made," not "which AI made this."

**Deterministic scan:** the bundled detector over the changed UI files returned a single finding — `--ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1)` in `globals.css:181`, an overshoot ("bounce") easing that trips the no-bounce rule. Everything else (gradient text, glassmorphism-as-default, identical card grids, eyebrow spam) came back clean. No false positives.

**Browser evidence (direct inspection, not overlay injection):** verified this session at 1440 and 390 — contrast clean (0 failures across 454 text elements), CLS 0.00, no console errors (one pre-existing framer `useScroll` advisory). The LLM review and detector agree the surface is clean; the detector caught the easing the review would otherwise have filed as a minor.

## Overall Impression

The page is beautiful and credible, and it earns belief the right way: it argues the verification thesis, then *proves* it with a live in-browser tamper demo. The craft is real. The biggest gap is not visual — it's **conversion architecture**: a convinced reader has nowhere to act until the very bottom, and on mobile there is no visible CTA at all. The page is built to persuade but not to capture.

## What's Working

- **The live tamper demo is the conviction peak, and it's well-placed.** Letting the visitor break a real SHA-256 chain in their own browser is the single most persuasive element; it converts an abstract claim into a felt one, mid-page where conviction should build.
- **Honest-numbers discipline + real screenshots.** No fabricated proof, DEMO labels intact, real app captures. For a trust-first brand this is the whole game, and it's held.
- **Aesthetic restraint and rhythm.** Whitespace, one accent, contrast-serif numerals, and the pinned act give the page a confident, institutional calm that matches the brand personality.

## Priority Issues

### [P1] No conversion path until the bottom of the page
- **Why it matters**: Pre-launch, the success metric is qualified signups. The only waitlist capture is the final CtaRidge after ~10 sections; the hero leads with a *learn* link ("How verification works"), and the header CTA ("Browse traders") is the explore path. A reader convinced by the tamper demo (section 7) has no nearby way to act and must scroll to the end. The funnel has one exit, far from every peak.
- **Fix**: Give the hero a primary conversion CTA (or a clear "Join the waitlist" that anchors/opens the form), and add a capture moment right after the tamper demo while conviction is highest. Keep the long-scroll narrative, but stop making conversion a single bottom-of-page event.
- **Suggested command**: `/impeccable layout` (CTA placement / hierarchy) or `/impeccable craft` (a persistent/sticky CTA).

### [P2] Mobile header has no visible CTA
- **Why it matters**: The dark "Browse traders" block is `hidden md:flex` and "Log in" is `hidden ... sm:inline-block`, so on a phone the header is logo + theme toggle + hamburger only. Casey (one-handed, interrupted) has no surfaced action; conversion requires opening the menu or scrolling to the very bottom.
- **Fix**: Surface a compact primary CTA in the mobile header (or a sticky bottom bar in the thumb zone).
- **Suggested command**: `/impeccable adapt`.

### [P2] "By the numbers" mixes measured data with rhetorical constants
- **Why it matters**: Three cells are live DB counts (trades hashed, anchors, verified traders); three are claims dressed as metrics ("$0 held in custody", "100% re-derivable", "SHA-256"). Setting constants in the same big red serif numerals as live data slightly oversells, and the skeptical accredited-investor/reviewer persona — the one this brand most needs to win — will notice. It quietly undercuts the honest-numbers thesis the rest of the page upholds.
- **Fix**: Visually separate the *measured* counts from the *structural facts* (different treatment, or two labeled groups), so the live numbers read as live and the facts read as facts.
- **Suggested command**: `/impeccable clarify` (framing/copy) + `/impeccable layout`.

### [P2] The pinned scroll-jacked pillars risk disorientation and low discoverability
- **Why it matters**: Scroll-jacking holds the viewport while the act plays; some users feel "stuck," and it isn't obvious the tab-nav (Verification/Mirroring/...) is clickable or that scrolling advances the pillars. Riley scrolling fast may overshoot or feel the jank. It's a deliberate reference device, so this is a refinement, not a removal.
- **Fix**: Add an in-act progress affordance and make the tabs read as interactive (hover/cursor/active treatment); consider a "scroll to advance" cue on first entry.
- **Suggested command**: `/impeccable animate` or `/impeccable polish`.

### [P2] Crypto jargon precedes the payoff for non-technical investors
- **Why it matters**: "Hash chain / SHA-256 / re-derived" lands before the tamper demo explains it. Accredited investors are financially literate but not all are technical (Jordan the first-timer); the value ("a track record nobody can quietly edit") is plainer and more compelling than the mechanism name.
- **Fix**: Lead the thesis with the plain benefit, let the cryptographic term follow as the *how*. One early plain-language gloss carries most readers to the demo.
- **Suggested command**: `/impeccable clarify`.

## Persona Red Flags

**Jordan (first-timer / non-technical accredited investor)**: meets "hash chain / SHA-256" before understanding why it matters; the primary thing to *do* is ambiguous (learn link vs browse vs a waitlist 10 sections away); may scroll-bounce before reaching the demo that would have convinced them.

**Casey (distracted mobile user)**: no visible header CTA on a phone; must open the hamburger or scroll to the bottom to act; the pinned act degrades to a clean list (good); thumb-zone is fine at the bottom, but *discovery* of the action is the failure.

**Riley (stress tester)**: a malformed email round-trips to the server instead of getting inline feedback; if the DB counts are ever 0, the hero "By the numbers" reads "0 trades hashed" and undercuts the pitch; fast trackpad scrolling can feel janky against Lenis + the scroll-jack.

**Skeptical reviewer (project persona — the accredited investor doing diligence)**: loves the live, re-derivable tamper demo (exactly what earns trust); will clock the "By the numbers" grid mixing claims with data; once convinced, faces a long path from belief to action.

## Minor Observations

- Closing CTA headline "A track record you can re-run." is abstract at the moment of conversion, and the supporting copy opens with limitations ("Pre-revenue and pre-license"). Honesty is on-brand, but the close could motivate as well as reassure.
- The top strip's "See how verification works" duplicates the hero's "How verification works" link.
- `--ease-spring` overshoot easing (detector) — swap for a clean ease-out if it's used on UI transitions.
- Waitlist email could validate format inline for instant feedback rather than a server round-trip.
- StatsGrid shows "0" on an empty DB — a weak first impression on a fresh deploy (edge case; seeded data masks it today).

## Questions to Consider

- What is the single action you want a convinced visitor to take, and how many scrolls away is it from the moment they're convinced?
- Is the long-scroll-then-convert deliberate (earn belief before asking), or an accident of building the narrative before the funnel?
- Does the non-technical accredited investor understand the *value* before they hit the *vocabulary*?
- What would the closing CTA say if it led with what the reader gains rather than what you don't yet have?
