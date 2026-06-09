# Design system

The web app's visual language, rebuilt 2026-06 as **modern enterprise**
(V7-inspired) — the register of a serious, well-funded AI/finance product.
**Dark-first:** a near-black neutral charcoal canvas, clean **sans** display
type (Inter, tight tracking, heavy weight), **rounded cards** that hold small
product mockups, **white/monochrome pill** CTAs, a single restrained accent, and
**light off-white interlude bands** in the middle of long pages. A subtle
atmospheric glow sits behind the hero and closing CTA. Color is still reserved
for meaning (gains / losses), not decoration. Light + dark, switchable, dark by
default. The mechanics live in `apps/web/tailwind.config.ts` and
`apps/web/src/app/globals.css`.

**Why this exists:** the previous "editorial finance" pass (warm paper,
Newsreader serif, hairline rules, sharp corners, no gradients/pills) read as
generic and was rejected. Before that, an even earlier neon "Stripe-style"
gradient pass was also rejected. The current system targets a specific,
distinctive reference (the V7 site) — dark, calm, product-forward — rather than
a generic style. The thing to avoid is genericness, not any one technique.

**Still banned (the real anti-goals):** neon / multi-stop / rainbow gradients as
decoration; fabricated social proof (client logos, testimonials, made-up stat
cards) — we are pre-launch and show only honest numbers; gradient-filled
headline words or numbers; presenting synthetic/demo performance as real. The
hero/CTA `hero-aura` is a *single, very-low-opacity* radial vignette, not a
decorative wash — keep it restrained.

## Theming (light + dark, dark-default)

Tokens are **CSS variables** in `globals.css`. **Dark is the default** (set on
`<html class="dark">` server-side and by the no-flash script). The light tokens
live under `:root, .light`; the dark tokens under `.dark`. Both `.light` and
`.dark` re-scope the variables, so a section opts into the opposite mode by
carrying the class — this is how the long **light interlude region** sits inside
the dark page (`<div className="light bg-canvas text-ink">…`), and how the
always-dark footer carries `.dark`.

The Tailwind config maps each token to `rgb(var(--token) / <alpha-value>)` so
`/opacity` modifiers work AND values flip per theme. Translucent tokens (`line`,
`line-strong`) are stored as whole color strings.

- Applied by a **no-flash inline script** in `layout.tsx`: stored
  `localStorage.theme` wins; otherwise **dark** (not OS-following). `<html>` has
  `suppressHydrationWarning` and a default `dark` class to avoid a light flash.
- `ThemeToggle` (`components/theme-toggle.tsx`) flips the class via `lib/theme.ts`.

**Never hardcode hex in components.** Use the token classes. Raw color lives
only in `globals.css` (the variable definitions) and a few qualitative chart
palettes (categorical regime lines).

## Tokens

Names (same in both themes; values differ):

- Text: `ink` (near-white on dark / near-black on light) / `ink-muted` /
  `ink-subtle`.
- Surfaces: `canvas` (the base — true near-black `#080809` dark / warm paper
  cream `#F0EEE7` light) / `canvas-alt` (a deeper band) / `canvas-card` (the
  *raised* card — lighter than canvas on dark, near-white on light). Cards sit on
  `canvas-card`; product-window mockups sit on `canvas` so they read as an inset
  screen.
- Borders: `line` (hairline) / `line-strong`. They define cards and dividers.
- Brand: `brand` — the single accent, a restrained slate (`#404756` on light,
  `#9CA5B8` on dark), almost monochrome. Used for eyebrows (`.kicker`), links,
  and small marks **only** — CTAs are monochrome (see Buttons). `accent` and
  `spring` are **aliases of `brand`** so legacy call sites resolve to the one
  accent.
- Semantic (P&L — clean, never neon): `success` / `danger` / `warn`.
  `term-green` / `term-amber` alias these for small status dots.

There is **no decorative gradient token**. The retired `bg-brand-gradient` /
`bg-hero-wash` keys are kept as *flat* fills so any not-yet-reworked call site
renders a solid color. The only intentional gradients are the `.hero-aura`
radial vignette and chart area fills.

Elevation: rounded cards carry `shadow-soft` (visible on light, near-flat on
dark — dark leans on the `line` border). `shadow-soft-lg` is for the rare
floating element (e.g. the hero product card).

## Typography

- **Display** (`.display`, **Hanken Grotesk**, sans): all headlines. Heavy weight
  (600+), tight tracking (`-0.025em`), tight line-height. Per-use `text-*` sizes
  (often `clamp()`) layer on top. Redefining `.display` re-skins every heading.
  There is **no serif face** (deliberately not Inter, which reads as the AI
  default).
- **Lede** (`.lede`, Hanken Grotesk weight 400): calm sub-headline / intro paragraphs.
- **Sans** (`--font-sans`, Hanken Grotesk): body, UI, buttons, labels — and
  headlines. `--font-display` aliases it for any stray `font-display` utility.
- **Mono** (`--font-mono`, JetBrains Mono): numeric/tabular data only — via
  `.nums` (tabular-nums, tight tracking). Also fine on tickers, hashes, paths.
  **Not** on headings.

Eyebrows use `.kicker` (brand, uppercase, tracked). Quiet labels and table
headers use `.label` (ink-subtle, uppercase, tracked). The wordmark uses
`.brand-text`.

## Shape, spacing, motion

- **Restrained rounding.** The Tailwind radius scale is `sm 6 / DEFAULT 8 / md 10
  / lg 12 / xl 16 / 2xl 20 / 3xl 24`, `full` for dots/avatars. Cards are
  `rounded-xl`, buttons `rounded-lg`, inputs `rounded-lg`. Deliberately **not**
  full pills or bubble-rounded cards — over-rounding reads as a template.
- **Cards.** `rounded-xl border border-line bg-canvas-card` (the `Card` primitive
  / `.panel` class), near-flat on dark. Small mockups go inside a `ProductWindow`
  (a framed inset panel); the prominent landing cards use **real screenshots**
  (see Charts & mockups).
- **Buttons** (`components/ui/button.tsx`, unchanged `cva` API): `primary` is the
  **monochrome workhorse** — `bg-ink text-canvas`, so it auto-renders as a light
  button on dark and a dark button on light. `secondary` / `outline` are bordered
  transparent; `ghost`, `link` retained. The `gradient` variant collapses to
  `primary`.
- **Section rhythm.** Long pages alternate: a **dark top** (hero → stats), a
  **light interlude** (product, league, security, get-started, FAQ — wrapped in
  `.light`), then a **dark closing CTA** + the always-dark footer. Sections are
  separated by `border-b border-line`.
- **Atmospheric glow:** `.hero-aura` (a `::before` radial vignette) + optional
  `.dot-grid` texture on dark hero/CTA bands only. Restrained.
- **Data as tables** still holds for dense data: league tables (column header in
  `.label`, rows `divide-y divide-line`, numbers `.nums`), tear-sheets. The home
  league table is wrapped in a rounded card.
- Respect `prefers-reduced-motion` (handled globally in `globals.css`).

## Charts, mockups & real screenshots

Hand-rolled SVG (no charting lib). Colors from CSS variables via `currentColor`
/ `stroke-*` / `fill-*` — never raw hex. Equity curves use `success`/`danger` by
direction; keep them near-monochrome (avoid colourful abstract charts — they read
as a stock template). Small glyphs live in `components/landing/mockups.tsx`
(`MiniEquityChart`, `MiniMirror`, `MiniChain`, `MiniFeeBar`, `MiniVerify`,
`MiniTearSheet`) — pure, static, token-coloured.

**The prominent landing cards use REAL screenshots of the app**, not mock
graphics — this is what most separates it from a generic template, so keep it.
They live in `apps/web/public/shots/` (`profile`, `marketplace`, `leaderboard`,
`stress`, `verify`) and are wired via `BrowserShot` / `ShotCard` in
`app/(marketing)/page.tsx`. To regenerate after a UI change: seed demo data
(`pnpm --filter @tim/engine run seed:trader -- --rebuild`), run the app, capture
each page with headless Chrome at `--force-device-scale-factor=2`, and crop the
top marketing chrome (~264px at 2×) before saving. The shots include the DEMO
banner on purpose (honest).

## Honesty guardrails (override "match the reference")

We are pre-launch and pre-license. **Do not** add client logo walls, customer
testimonials, or invented stat cards to mimic a reference site — replace those
slots with honest content (real platform counts, the verifiable tech stack, real
product screenshots). Placeholder quotes must be labelled "Illustrative." Keep
the **DEMO** marker on any seeded-data surface and the pre-license status
visible. No em dashes in user-facing copy. Trust is the product.

## Adding a surface

Reach for the existing primitives (`Button`, `Card`, `Input`, `ProductWindow`,
`.display`, `.lede`, `.nums`, `.kicker`, `.label`, `.container-wide`/`-narrow`)
and token classes. A new page should need no new colors. Dark is the default;
use a `.light` wrapper for a light band. Keep mono confined to data.

## Composition (anti-template rules, added 2026-06)

The 2026-06-09 craft pass exists because the V7 *tokens* alone still read as
"AI generated": the tell was the **skeleton** (centered hero, logo strip,
quote cards, uniform 4-card grids, every section `container-wide py-20` with
the same rhythm). Durable composition rules that replaced it:

- **Left-aligned, editorial layouts.** No centered hero stacks. Use 12-col
  asymmetry: margin annotations beside screenshots, split heading rows (h2
  left, explainer right), alternating numbered rows instead of card grids.
- **Numbered sections.** Kickers carry a mono index ("01 · The mechanism" …
  "06 · Next"). Lists use mono indexes + hairline dividers, not icon ticks.
- **The chain is the visual identity.** The landing centerpiece is
  `components/landing/chain-tamper-demo.tsx`: four demo trades hashed into a
  real SHA-256 chain by the visitor's browser (Web Crypto, nothing
  precomputed); a toggle edits one digit of one price and every downstream
  block visibly fails against the recorded root. Honest by construction.
  Lean on chain artifacts (mono hashes, block indexes, ledger rows) wherever
  a surface needs character.
- **No quote cards, even labeled "Illustrative."** They read as filler. The
  landing carries zero quotes; honest numbers and real screenshots only.
- **Stats as a ledger strip** (oversized `.nums` + hairline left borders +
  a mono "rails:" line), never boxed stat-card grids.
- **Dense data as tear-sheet ledgers.** The marketplace is hairline-divided
  rows whose column headers are the sort links; one quiet toolbar band, not
  a boxed filter card.
- One orchestrated load-in (`.rise` + staggered inline `animation-delay`)
  on the hero only; micro-motion elsewhere stays subtle.

## Rollout status

**Foundation + landing + marketplace** are on the V7 system: tokens
(dark-first charcoal + light interlude), Hanken Grotesk sans display, rounded
cards, the `hero-aura`, the rebuilt landing (`app/(marketing)/page.tsx` +
`components/landing/`, including the chain-tamper demo), header, footer, and
the ledger-style marketplace (`app/marketplace/page.tsx`). Every other surface
(trader profile, stress lab, dashboard, paper, admin, auth) **inherits** the
new tokens and primitives — they pick up dark-default, rounded cards, and
monochrome buttons automatically — but their page-level layouts are not yet
hand-rebuilt to full fidelity; tighten them surface-by-surface as you touch
them, holding to the composition rules above. `shots/marketplace.png` was
regenerated 2026-06-09 for the new ledger layout (use a `?q=demo` filter when
capturing so seeded demo traders, not ad-hoc test accounts, fill the frame).
