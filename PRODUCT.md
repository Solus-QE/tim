# Product

> Strategic context for design work. Answers who / what / why.
> The visual system (how it looks) lives in [`docs/design.md`](docs/design.md).
> User-facing brand name is **Sisul**; `tim` is the internal repo codename.

## Register

brand

> The signal is split: there is also a substantial product app (dashboards,
> mirror simulation, paper desk, admin queue). The *default* register is brand
> because the active phase is pre-launch positioning (YC + accredited-investor
> outreach), where the public surface and trust narrative carry the most design
> weight. Override per task when working inside the app shell, where design
> SERVES the workflow rather than being the product.

## Users

Three audiences, all US-based, encountering the marketing surface first:

- **Accredited investors** evaluating whether to allocate. Financially literate,
  skeptical, time-poor, used to institutional materials. Their context is due
  diligence: they are deciding whether a stranger's track record is real and
  whether the mechanism is legitimate. The job to be done is *verify, then
  trust* before any money conversation.
- **Profitable algorithmic traders** deciding whether to list. They have a real
  edge and are protective of it. They want proof that the platform proves their
  record honestly (the cryptographic hash chain) and that listing is paper-first
  and low-commitment. The job: *understand the mechanism and the verification
  story* well enough to onboard.
- **Investors / partners / regulators reading critically** (YC reviewers, RIA
  counsel, press). They are looking for what is overstated. The surface must
  survive a hostile read: every claim is either live-true or clearly labeled
  simulation.

Across all three the emotional target is **earned confidence** — the calm
certainty that comes from being able to check the claim yourself.

## Product Purpose

Sisul is a pre-launch US marketplace connecting profitable algorithmic traders
with accredited investors, mirroring trades across Separately Managed Accounts
under an RIA umbrella. The differentiator is **verifiable performance**: a
cryptographic hash chain (anchored via OpenTimestamps) proves a trader's record
was pulled from a broker and not edited after the fact.

We are pre-license. No real money moves and no real allocations execute; the
marketplace, dashboards, mirror simulation, and admin queue are live, and the
legal gate is what is pending. Success for the marketing surface is: a qualified
visitor leaves convinced the verification thesis is real, understands the
mechanism, and takes the appropriate next step (join the waitlist, express
interest, or begin paper-first onboarding) without ever being misled about what
is live versus simulated.

## Brand Personality

**Verified, restrained, institutional.**

- *Voice:* precise, sober, plainspoken. States what is true and links to the
  proof. Never sells with adjectives where a number or a verifiable artifact
  will do.
- *Tone:* calm and confident, the register of serious financial infrastructure
  (think a clearing house, not a trading app). Comfortable with whitespace and
  silence; persuades by clarity, not volume.
- *Emotional goal:* the visitor should feel they are being treated as an adult
  and given the means to check the claim themselves. Confidence is *earned* on
  the page, not asserted.

## Anti-references

What this must explicitly NOT look like:

- **Crypto / degen trading apps.** No Robinhood-style gamification, neon greens,
  confetti, streaks, urgency, or "to the moon" energy. We are an RIA-umbrella
  marketplace, not a casino. P&L stays true green / true red and is never
  celebratory.
- **Generic fintech SaaS.** No navy-and-gold corporate palette, no hero-metric
  template (big number / small label / supporting stats / gradient accent), no
  endless identical icon + heading + text card grids, no stock photos of
  teams / offices / handshakes.
- **AI-slop landing.** No warm-cream / beige canvas, no tracked uppercase eyebrow
  above every section, no numbered 01 / 02 / 03 markers as default scaffolding,
  no gradient text. (These are already banned in `docs/design.md`; they stay
  banned.)
- **Fabricated trust signals.** No invented client logos, testimonials, or stat
  cards; no synthetic / demo performance presented as real. This is a hard
  regulatory and trust line, not a stylistic preference. Seeded data always
  carries the DEMO marker; the pre-license strip stays visible.

## Design Principles

1. **Trust is the product.** Judge every decision by whether it increases or
   erodes credibility under a skeptical read. Prefer verifiable artifacts over
   assertions: surface the open hash chain, deep-link to `/verify`, show the
   mechanism. If a choice makes the page more impressive but less checkable, it
   loses.
2. **Honest numbers, never fabricated proof.** Pre-launch we show only real live
   figures; everything synthetic is labeled DEMO. No invented social proof. When
   we have no honest number for a slot, we change the layout rather than invent
   one. (Regulatory + trust hard line, not a guideline.)
3. **Calm confidence over hype.** Persuade through clarity, stillness, and
   evidence, not urgency or spectacle. Radical whitespace and one idea per fold
   are the register. Motion is editorial and earns its place; it never gates
   visibility or manufactures excitement.
4. **Respect the regulatory frame as a design constraint.** No money-moving CTAs
   or capabilities we cannot legally offer pre-license; accredited-investor
   framing where it belongs; the pre-license strip stays visible. Design never
   implies more than the platform can lawfully do today.
5. **Preserve the committed identity; refine, don't reinvent.** The
   Tresmares-faithful register (pure-white canvas, the single #E41613 red,
   full-bleed grayscale photography, Switzer + Fraunces, the pinned
   morphing-blocks act) is a deliberate, shipped identity — not a reflex default.
   Treat the Fraunces serif and the editorial-typographic lane as
   identity-preserved, not as things to "correct." Differentiate from the
   saturated editorial lane the way this brand already does: the photography, the
   specific red, and the signature scroll acts. Greenfield surfaces inherit these
   tokens; they do not introduce new palettes.

## Accessibility & Inclusion

- **Target: WCAG 2.2 AA.** Body text >= 4.5:1 against its background (watch the
  muted-gray ramp on the near-white canvas — bump toward `ink` if a value is even
  close); large text >= 3:1; placeholder text held to the same 4.5:1.
- **Reduced motion is a ladder, not a switch** (already implemented): Lenis never
  starts, scroll-driven reveals stay inert, keyframes collapse, and content is
  always fully visible and native-scrolled. Honor the load-bearing fail-safe
  contract — nothing hides content unless JS is running, motion is allowed, and
  the element is provably below the viewport.
- **Color is never the only channel** for meaning. P&L direction carries an
  up/down cue and context, not red/green alone; the brand red and the danger red
  are deliberately separate tokens and must not be conflated on data surfaces.
- **Keyboard + focus:** full keyboard navigability and a visible focus ring (the
  red focus ring) on every interactive element; semantic z-index scale for
  layered UI.
