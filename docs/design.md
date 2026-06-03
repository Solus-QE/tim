# Design system

The web app's visual language, rebuilt 2026-06 as **editorial finance** — the
register of a serious financial publication (Economist / FT / Bloomberg), not a
SaaS landing page. Warm paper, near-black ink, ONE sober navy accent, hairline
rules instead of cards-and-shadows, sharp corners, and a serif display face.
**No gradients, no pill buttons, no rounded-2xl card grids, no glow shadows.**
Color is reserved for meaning (gains / losses), not decoration. Light + dark,
switchable. The mechanics live in `apps/web/tailwind.config.ts` and
`apps/web/src/app/globals.css`.

**Why this exists:** an earlier "Stripe-style" pass leaned on a multi-stop
gradient, pill buttons, tilted product mocks with fake browser chrome, and
shadowed rounded cards — which read as a generic AI-generated template. The
editorial system is the deliberate correction. If you find yourself reaching
for a gradient, a pill, a soft drop-shadow, or a `rotate-[…]` mock, stop — that
is the look we left behind.

**Anti-goal (the AI-template tells, banned):** gradients of any kind as
decoration; pill / fully-rounded buttons; `rounded-xl`+ cards in evenly-spaced
shadowed grids; fake browser chrome (traffic-light dots); tilted/rotated
"floating" UI; gradient-filled headline words or numbers; glow/brand-colored
shadows; centered hero with a stat card. Favor: left-aligned editorial layout,
hairline rules and real borders, sharp corners, big serif headlines, data set
as **tables / tear-sheets / league tables**, generous whitespace, and the one
accent used sparingly.

## Theming (light + dark)

Tokens are **CSS variables** in `globals.css` under `:root` (light) and `.dark`
(dark). The Tailwind config maps each token to `rgb(var(--token) /
<alpha-value>)` so `/opacity` modifiers work AND values flip per theme.
Translucent tokens (`line`, `line-strong`) are stored as whole color strings.

- Applied by a **no-flash inline script** in `layout.tsx` that reads
  `localStorage.theme` (falling back to `prefers-color-scheme`) and sets `.dark`
  on `<html>` before first paint. `<html>` has `suppressHydrationWarning`.
- `ThemeToggle` (`components/theme-toggle.tsx`) flips the class via `lib/theme.ts`.

**Never hardcode hex in components.** Use the token classes. Raw color lives
only in `globals.css` (the variable definitions) and a few qualitative chart
palettes (categorical regime lines).

## Tokens

Names (same in both themes; values differ):

- Text: `ink` (warm near-black) / `ink-muted` / `ink-subtle`
- Surfaces: `canvas` (warm paper) / `canvas-alt` (deeper paper band) /
  `canvas-card` (near-white raised). In dark mode these are warm near-blacks.
- Borders: `line` (hairline) / `line-strong`. These do the structural work
  that shadows used to.
- Brand: `brand` — the single accent, a deep sober editorial blue
  (`#1D3E63`, lifted to `#7CA7D9` in dark for legibility). Used for eyebrows
  (`.kicker`), links, and small marks. `accent` and `spring` are **aliases of
  `brand`** so legacy call sites resolve to the one accent.
- Semantic (P&L, desaturated/print-like — never neon): `success` (forest) /
  `danger` (brick) / `warn` (ochre). `term-green` / `term-amber` alias these
  for small status dots.

There is **no gradient token**. The retired `bg-brand-gradient` /
`bg-hero-wash` keys are kept in the Tailwind config as *flat* fills so any
not-yet-reworked call site renders a solid editorial color instead of breaking.
Do not use them in new code.

Elevation: essentially flat. `--shadow-card` is a near-invisible hairline;
`shadow-soft-lg` is reserved for the rare floating element. Default to a
**border**, not a shadow.

## Typography

- **Display** (`--font-display`, **Newsreader**, a serif): all headlines and
  large editorial text. The `.display` class sets family/weight/tracking;
  per-use `text-*` sizes (often `clamp()`) layer on top. Redefining `.display`
  re-skins every heading. Italic is available for editorial emphasis (e.g. the
  hero's "*proven on-chain.*").
- **Lede** (`.lede`, also Newsreader at weight 400): serif lead/intro
  paragraphs — the broadsheet voice under a headline.
- **Sans** (`--font-sans`, Inter): body, UI, buttons, labels.
- **Mono** (`--font-mono`, JetBrains Mono): numeric/tabular data only — via
  `.nums` (tabular-nums, tight tracking). Also fine on tickers, hashes, paths.
  **Not** on headings.

Eyebrows use `.kicker` (brand, uppercase, tracked). Quiet labels and table
headers use `.label` (ink-subtle, uppercase, tracked). The wordmark uses
`.brand-text` (serif).

## Shape, spacing, motion

- **Sharp corners.** The Tailwind radius scale is overridden to ~2px (`sm`/
  `DEFAULT`/`md`/`lg`), 3–4px for the larger keys; `rounded-full` survives for
  dots and avatars only. There are no pills.
- **Cards → bordered blocks.** Use `border border-line bg-canvas-card` (the
  `.panel` class) — flat, hairline, sharp. No hover-lift, no shadow.
- **Hairlines as structure:** `border`/`divide` with `line`, the `.hairline`
  rule, `.term-rule` (center-fading). Sections are separated by `border-b
  border-line`, not whitespace alone.
- **Data as tables:** tear-sheets (label/value rows), league tables (column
  header in `.label`, rows in `divide-y divide-line`, numbers in `.nums`). See
  the home hero tear-sheet and the featured league table.
- **Inverted band** (editorial rhythm): wrap a section in `dark` + `bg-canvas
  text-ink` for a flat near-black "black page" with cream text. Straight edges,
  no gradient, no blobs. See the home closing band.
- Buttons (`components/ui/button.tsx`, unchanged `cva` API): `primary` (solid
  ink — near-black on paper, cream on dark), `accent` (navy fill), `secondary`
  / `outline` (bordered), `ghost`, `link` (real underline). The `gradient`
  variant now collapses to solid ink.
- Respect `prefers-reduced-motion` (handled globally in `globals.css`).

## Charts

Hand-rolled SVG (no charting lib). Colors from CSS variables via inline `style`
or `currentColor` / `stroke-*` / `fill-*` — never raw hex. Keep them flat and
monotone: a single ink or semantic stroke, **no gradient area fills**. Equity
curves use `success`/`danger` by direction; marker halos use `stroke-canvas`.

## Adding a surface

Reach for the existing primitives (`Button`, `Card`, `Input`, `.display`,
`.lede`, `.nums`, `.kicker`, `.label`, `.container-wide`/`-narrow`) and token
classes. A new page should need no new colors and no gradient. Prefer a table
or a bordered block to a card grid. Keep the DEMO marker visible on any
seeded-data surface, and keep mono confined to data.

## Rollout status

The whole app is on the editorial system. The foundation (tokens, type,
primitives) applies everywhere; the **public surface** — landing, marketplace,
leaderboard, trader profile, how-it-works, sign-in, about, press, plus the
header/footer — is fully reworked into editorial layouts (league tables, the
hero tear-sheet, hairline KPI strips, underline segmented controls, serif
numerals). Gradients, pill buttons, and brand-glow shadows have been removed
**app-wide** (verified by grep). The signed-in surfaces (dashboard, mirror,
paper, admin, security) inherit the new tokens/primitives — sharp corners, flat
borders, serif display, no pills/gradients — and read editorial; their finer
page-level layouts get tightened as they're touched. Charts keep semantic
P&L colors; converting any remaining gradient area-fills to flat is the one
open follow-up. When you touch any page, hold to the patterns above.
