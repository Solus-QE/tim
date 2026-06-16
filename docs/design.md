# Design system

## Current direction (2026-06-16) — app-wide monopo dark rebrand

**This section is the source of truth and supersedes the Tresmares light-register
description below (kept as history).** The whole app now wears the landing's
**monopo register**: a single-theme, cool achromatic **dark** system.

- **One theme, dark.** `html` ships `class="dark"`; there is no toggle and no
  no-flash swap (both removed). The `.dark` block in `globals.css` is the live
  palette; the `:root,.light` light tokens are dead/unused (kept only so the
  variable names resolve).
- **Cool achromatic palette.** Pure-black canvas (`--canvas` #000, `--canvas-alt`
  #0A0A0A, `--canvas-card` #171717), near-white ink (`--ink` #FAFAFA, `--ink-muted`
  #A3A3A3 neutral-400, `--ink-subtle` #8A8A8A), white hairlines at low alpha
  (`--line` rgba(255,255,255,.10) etc.). Never the old warm obsidian.
- **The accent is now WHITE (monochrome).** `--brand`/`--accent` = #FFFFFF with
  black `--brand-fg`, so every `bg-accent` pill is white-with-black-text and every
  `text-accent`/focus ring is white. **The Tresmares red #E41613 is retired from
  chrome.** It survives only as a defined-but-unused token.
- **P&L green/red is the only colour left.** `--success` / `--danger` stay true
  green/red and remain the sole hues in the UI, always with up/down context
  (color is never the only channel). The qualitative regime palette in
  `stress-compare-chart.tsx` and the verified-green badge are the other sanctioned
  data-colour exceptions. Never set P&L in the accent.
- **Type: monopo register.** Switzer throughout; `.display` and `.statement`
  lightened to weight 400 (from 500) so app headings read in the landing's
  whisper voice while staying legible at small sizes. The landing's `.mono-*`
  classes (whisper-300) carry the monumental landing heroes. Fraunces serif
  numerals are no longer the headline device but the family stays available.
- **Cinematic on the landing, restrained on product UI.** The landing keeps the
  full treatment (WebGL mercury field, curtain preloader, pinned morphing act,
  scroll choreography). Dashboards, paper desk, admin, onboarding, and forms get
  the dark monopo type + black/white framing but stay calm, dense, and fast — no
  mercury fields or scroll acts.
- **Mechanics.** The rebrand was done at the **token level** (rewrite the `.dark`
  vars), so every token-based page flipped at once; outside `components/landing/`
  almost nothing hardcodes colour. OG images (`opengraph-image.tsx` ×2) were
  re-paletted to monochrome (verified-green + P&L kept). Still true: never
  hardcode hex in components, use token classes; keep DEMO markers + the
  pre-license strip; brand-red and danger-red remain separate tokens.

---

## Legacy: Tresmares light register (historical, superseded 2026-06-16)

The web app's visual language, rebuilt 2026-06-15 as a **faithful clone of the
tresmarescapital.com register** (the user's explicit, repeated reference). This
supersedes the 2026-06-14 "light editorial" pass: a **crisp pure-white / near-
black** register (the earlier warm-cream canvas was corrected to the reference's
true #FFFFFF on 2026-06-15), with the things that pass actually lacked —
**full-bleed grayscale photography, the exact red accent #E41613, high-contrast
serif numerals, a much larger word-stack hero, the signature pinned
"morphing-blocks" act, the scattered-anchor "reach" section, and the left-edge
red scroll dot.**
Light-first; the dark theme survives behind the toggle. Mechanics live in
`apps/web/tailwind.config.ts`, `apps/web/src/app/globals.css`, and the landing
components in `apps/web/src/components/landing/`.

**The register (what makes it not read AI-generated):** confident scale (one
grotesk at huge sizes with tight negative tracking and sub-1.0 leading),
radical whitespace and stillness, monochrome bones with one red accent, **full-
bleed grayscale landscape/macro photography**, **statistics set in a contrast
serif**, and scroll-driven motion that is calm not busy (parallax photo, word-by-
word scrubbed statements, the pinned morphing-shapes pillar act). It is a direct
homage to tresmarescapital.com applied to honest Sisul content.

**Still banned (the real anti-goals, override everything aesthetic):**
fabricated social proof (client logos, testimonials, made-up stat cards) — we
are pre-launch and show only honest live numbers; presenting synthetic/demo
performance as real; em dashes in user-facing copy; multi-hue/rainbow gradients
and decorative color washes; P&L in the brand red (P&L stays true green / true
red — see the brand-red vs danger-red note under Tokens). **Atmospheric
grayscale photography (summits, ridges, nature macros) is now IN** — it is the
reference's core device and carries the hero, the closing CTA, and the morphing
pillar shapes; it is brand atmosphere, never a fabricated claim. Stock photos of
*people/teams/offices* stay out (we have no real ones, and they'd read as fake
social proof). The product visuals stay real app screenshots
(`apps/web/public/shots/`). Keep the **DEMO** marker on seeded surfaces and the
pre-license strip visible. Trust is the product.

## Theming (light-default, dark behind the toggle)

Tokens are **CSS variables** in `globals.css`. The server ships `<html>` with no
theme class (light); the no-flash inline script in `layout.tsx` adds `dark` only
when `localStorage.theme === 'dark'` (stored preference wins; OS preference is
not consulted). `:root,.light` holds the light tokens, `.dark` the dark tokens;
both re-scope the variables, so a section can opt into the opposite mode by
carrying the class (the footer does this). `ThemeToggle` flips via
`lib/theme.ts` (whose SSR answer is now `light`).

The Tailwind config maps each token to `rgb(var(--token) / <alpha-value>)` so
`/opacity` modifiers work AND values flip per theme. Translucent tokens (`line`,
`line-strong`, `line-warm`, `dot`, glass) are stored as whole color strings.

**Never hardcode hex in components.** Use the token classes. Raw color lives only
in `globals.css`, the two OG image files (`next/og` runs outside the CSS
pipeline), and the qualitative regime palette in `stress-compare-chart.tsx`.

## Tokens

Light (the default):

- Text: `ink` (#2B2B2B soft near-black, never pure #000) / `ink-muted` (#5C5C5A) /
  `ink-subtle` (#7C7C78, the quietest structural gray). `cream` falls back to
  ink on light.
- Surfaces: `canvas` (**#FFFFFF pure white** — the reference's crisp white, NOT
  the old warm cream) / `canvas-alt` (#F7F7F7, the cool tint band used for tonal
  rhythm between sections) / `canvas-card` (#FFFFFF — cards are white on white,
  lifting only by their hairline) / `canvas-stage` (#E7E7E5, the mid-gray stage
  the pinned pillars act plays out on) / `canvas-deep` (#151414, the warm
  near-black the dark footer sinks to).
- Borders: `line` (#D5D5D5) / `line-strong` (#C2C2C2) / `line-warm` — cool
  neutral grays (the reference's 0.8px hairlines). `--dot` matches for the
  dot-grid.
- Accent: `brand` / `accent` — **Tresmares red #E41613** (the exact value, not
  the earlier #E1140F approximation), used SPARINGLY (primary CTA fill,
  active/hover, focus ring, the pre-license dot, the eyebrow kickers, the serif
  numerals, the morphing pillar shapes, the left-edge scroll dot). Pills carry
  WHITE text (`--brand-fg` #FFFFFF) on the red fill; red TEXT on the light
  canvas uses `accent-muted` (#B20E0B, AA-safe). `cat-blue` stays investor
  coding.
- Semantic: `success` #007A4D / `danger` #D92D20 / `warn` — P&L only, true
  green/red. **Brand-red (#E1140F) vs danger-red (#D92D20):** deliberately close
  but separate tokens. Brand red is for chrome (CTAs, accents, shapes); danger
  red is reserved for losses/destructive. The marketing pages have no P&L so they
  never collide; on data surfaces, P&L lives in tables with up/down context while
  brand red is on buttons. Never set P&L in `brand`.
- Shadows are near-flat; the design leans on hairline borders and whitespace, not
  big shadows.

Dark tokens (behind the toggle) are unchanged warm-obsidian values; see the
`.dark` block in `globals.css`.

## Typography

One confident grotesk carries the site; a contrast serif carries the big numbers
(the reference pairs a neo-grotesk with a serif for its statistics):

- **Display + body** (`.display`, `.lede`, body): **Switzer** (Fontshare, free
  ITF license), self-hosted variable woff2 at `apps/web/src/app/fonts/`, loaded
  via `next/font/local` as `--font-sans`; Tailwind's `display` family also points
  at `--font-sans`. Switzer stands in for the reference's PP Neue Montreal.
- **Display numerals** (`.serif-num`, Tailwind `font-serif`): **Fraunces**
  (Google, variable, `opsz` axis on), via `next/font/google` as `--font-serif`.
  Stands in for the reference's PP Fragment Serif. Reserved for LARGE display
  numbers (the stats grid, the pillar stats) — never body or UI. Usually red
  (`text-accent`).
- **Mono** (**DM Mono**): small numeric/tabular data via `.nums`, tickers, hashes
  only. Never on headings or the big numerals (those are `.serif-num`).
- `.display` is the editorial register: weight 500, `letter-spacing -0.032em`,
  `line-height 0.98`. Hero runs `clamp(3.25rem,11vw,10.5rem)` with tighter
  `leading-[0.9]`. `.statement` is the big calm one-thought-per-section line
  (`clamp(1.9rem,4.6vw,3.5rem)`), revealed word by word.
- Eyebrows: `.kicker` (neutral muted, uppercase, tracked); `.label` for quiet
  structure; `IndexKicker` ("01 — The mechanism") for numbered acts.

## Motion (editorial calm)

Infrastructure in `apps/web/src/components/motion/`:

- `motion-provider.tsx` — Lenis smooth scroll on the GSAP ticker, synced to
  ScrollTrigger; marketing layout only; never starts under reduced motion. Now
  also exposes the instance as `window.__lenis` so scroll-driven components (the
  pillars jump-nav) scroll through Lenis instead of fighting it.

**Tresmares landing components (`apps/web/src/components/landing/`, framer-motion):**
the reference's scroll choreography is built with **framer-motion** (`useScroll` /
`useTransform` / `useInView`, which read the real scroll position Lenis drives).
All respect `useReducedMotion` and render visible/static when motion is off.

- `hero-photo.tsx` — the summit sits in a RIGHT-weighted panel (left 40% stays
  clean white) so the huge ink word-stack reads on white, never fighting the
  dark peak. Scroll parallax (photo drifts + scales, headline lifts + fades), a
  word-stack headline that rises on load, a tagline lower-right, a scroll cue
  lower-left, and a single red mark on the far-left edge. Pulled up under the
  solid-white sticky header via `-mt-[100px]`.
- `scroll-progress.tsx` — the reference's quiet signature: one small red dot
  riding the far-left page edge, spring-tracking overall scroll progress.
  Mounted in the marketing layout; hidden under reduced motion / narrow widths.
- `scroll-statement.tsx` — one large centered statement whose words resolve from
  faint to ink, **scrubbed** to scroll progress (premium version of the one-shot
  `motion/word-reveal.tsx`).
- `stats-grid.tsx` — the "grid of numbers": a sticky intro on the left, and on
  the right TWO columns of tall hairline-bordered cells, the second column
  dropped half a cell so the numerals stagger as you scroll. Each cell = quiet
  label over a large red `.serif-num` numeral; live counts count up on view.
  Honest numbers only.
- `pillars-sequence.tsx` — **the signature act.** A tall section pins a
  `canvas-stage` gray stage (CSS sticky) while TWO offset red blocks slide and
  resize through four arrangements and ONE grayscale macro photo passes through
  them via `mix-blend-multiply` (the black plant darkens the red, the white
  ground drops out), a giant ghost word fades behind, and the left tab-nav +
  bottom-LEFT blurb (on gray, never over red) + bottom-right stats cross-fade.
  Desktop-only: reduced motion AND narrow viewports (`< md`) collapse it to a
  plain readable list. Stats are structural, never fabricated.
- `anchor-scatter.tsx` — the "reach" act, honest-content adaptation of the
  reference's scattered map: one large centered statement with a single red
  phrase, over a field of small rotated cards — each a REAL verification anchor
  (slug, root hash, date, head, BTC status) scattered along an arc, rising in on
  view. Renders nothing when no anchors exist; collapses to a horizontal
  scroller on mobile.
- `cta-ridge.tsx` — closing CTA: grayscale ridge bleeds behind a big headline
  with the canvas washing in from the left; wraps the waitlist form.
- `word-reveal.tsx` — **the signature motion.** Splits a statement into
  `<span class="word">` and reveals them in sequence (rise + fade, index-staggered
  via `--wi`) when the line enters the viewport. Fail-safe: with no JS or reduced
  motion the words render static and visible (see `.word-reveal` in `globals.css`).
- `split-reveal.tsx` — masked line reveal for the hero headline (GSAP SplitText
  after `document.fonts.ready`; server renders plain visible text).
- `parallax.tsx` — subtle scrubbed shift for the product/pricing visuals.
- CSS choreography survives: `.rise` hero stagger, `<Reveal stagger>` +
  `[data-rv]` choreography, `.rule-draw`, `AnimatedNumber` count-ups, button
  press physics, `.card-hover`, `.nav-underline`.

**Removed in this pass (do not reintroduce without a decision):** the WebGL
capital field (`components/three/*`), the cursor aura, the `.edge-glow` conic
border trace, and the `.text-shine` sweep. The `three` / R3F dependencies were
dropped from `apps/web/package.json`. The calm is the point.

**Reduced motion is a ladder, not a switch:** Lenis never starts,
SplitReveal/WordReveal/Parallax stay inert, and the global CSS override collapses
keyframes — content is always fully visible and native-scrolled.

**Fail-safe contract (load-bearing):** nothing may hide content unless JavaScript
is running, motion is allowed, and the element is provably below the viewport.
Motion enhances; it never gates visibility.

## Shape, structure & surfaces

Flat editorial: hairline-bordered cards (`canvas-card`) on the warm canvas, near-
zero-to-small radii, tonal rhythm from `bg-canvas-alt` bands rather than dark
acts. `.panel-inset`, `.dot-grid`, `.ruler`, `CornerTicks`, and `IndexKicker`
remain as quiet drafting marks, used sparingly. `.glass` and the dark
`canvas-deep` footer survive. Sections breathe (py-24 to py-44); one large
statement per act with room around it.

## Charts, mockups & real screenshots

Hand-rolled SVG, colors from CSS variables, equity curves by `success`/`danger`
direction. **The landing's product visuals are REAL screenshots of the app**
(`apps/web/public/shots/`), framed as browser windows in the ShotCarousel. They
currently still show the app in dark theme and should be **regenerated in the
light theme** (the app default is now light) at
`--force-device-scale-factor=2`; keep the DEMO banner in the shots on purpose.

## OG images

The two `opengraph-image.tsx` files still use the warm-dark palette; they
hardcode hex because `next/og` renders outside the CSS pipeline. They should be
re-paletted to the light system to match the site (pending).

## Adding a surface

Reach for the existing primitives (`Button`, `Card`, `Input`, `ProductWindow`,
`.display`, `.statement`, `.lede`, `.nums`, `.kicker`, `.label`, `.panel-inset`,
`.dot-grid`, `CornerTicks`, `WordReveal`) and token classes. A new page should
need no new colors. Light is the default; `.dark` is the toggle theme, so test
both. The accent stays sparing (CTA / active / focus); mono stays confined to
data; white-on-orange stays confined to pill buttons.

## Rollout status

Tresmares-faithful pass shipped 2026-06-15, then **refined the same day against
the live reference studied in-browser** (chrome-devtools): the canvas was
corrected warm-cream→pure-white #FFFFFF, brand red set to the exact #E41613,
hairlines to cool #D5D5D5, and the components rebuilt to the measured reference —
hero (right-weighted photo so the ink headline reads on white), `stats-grid`
(staggered two-column bordered cells), `pillars-sequence` (offset red blocks +
one macro photo via `mix-blend-multiply` on a `canvas-stage` gray stage; now
desktop-only with a mobile/reduced-motion list), plus the new `scroll-progress`
(left-edge red dot) and `anchor-scatter` (the honest "reach" section). The page
was re-sequenced to the reference rhythm (hero → statement → numbers → statement
→ pinned act → scatter → mechanism → product → both-sides → closing). Header is
solid white (was transparent→glass), logomark + tracked wordmark + right-edge
dark CTA block + mobile menu. Reference imagery in `apps/web/public/landing/`
(grayscale summit, ridge, four nature macros — generic atmosphere, not the
reference's own photos). Verified in Chrome at 1440 (light + dark) and 390px
mobile; typecheck + lint clean; a full-scroll capture was recorded with
Playwright (`landing-scroll.mp4`, gitignored scratch at the repo root).

App surfaces (dashboard, paper, admin, auth) and the other marketing pages
(how-it-works, marketplace, leaderboard, trader profile) inherit the red token +
fonts automatically; tighten rhythm and re-verify legibility surface-by-surface
as touched. **Still pending:** `public/shots/` were captured in the OLD ember/dark
theme (one shows an orange button) and should be regenerated in the light+red
theme; the OG images still use the old palette.
