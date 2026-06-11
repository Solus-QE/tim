# Design system

The web app's visual language, rebuilt 2026-06 against a specific reference:
the current cloudflare.com marketing site. **Light-first:** warm white
canvas, neutral near-black ink, hairline-bordered white cards, **one vivid
orange accent** (`#FF5E1F`) carried by **pill CTAs** and links, dot-grid
decor, and **warm near-black inset panels** for contrast bands. Dark mode is
the same language on the warm-dark palette (cream emphasis text, translucent
warm hairlines). Color is reserved for the single brand accent and for P&L
meaning (gains / losses); never decorative gradients. The mechanics live in
`apps/web/tailwind.config.ts` and `apps/web/src/app/globals.css`.

**Why this exists:** three earlier passes (a neon "Stripe-style" gradient
look, an editorial-finance serif look, and a V7-inspired dark-enterprise
look) all read as generic AI output and were rejected. The current system
replicates the design language of one concrete, well-crafted reference site
and adapts it to our content. We replicate layout patterns, palette, type
register, and shapes; we do **not** copy the reference's copy, illustrations,
logos, fonts (theirs are commercially licensed), or code.

**Still banned (the real anti-goals):** neon / multi-stop / rainbow gradients
as decoration; fabricated social proof (client logos, testimonials, made-up
stat cards) — we are pre-launch and show only honest numbers; gradient-filled
headline words or numbers; presenting synthetic/demo performance as real; em
dashes in user-facing copy.

## Theming (light + dark, light-default)

Tokens are **CSS variables** in `globals.css`. **Light is the default** (no
class on `<html>`; the no-flash script adds `dark` only when a stored
preference says so). The light tokens live under `:root, .light`; the dark
tokens under `.dark`. Both classes re-scope the variables, so a section opts
into the opposite mode by carrying the class — this is how the **dark inset
panels** sit inside light pages and how the always-dark footer carries
`.dark`.

The Tailwind config maps each token to `rgb(var(--token) / <alpha-value>)` so
`/opacity` modifiers work AND values flip per theme. Translucent tokens
(`line`, `line-strong`, `line-warm`, `dot`) are stored as whole color strings.

- Applied by a **no-flash inline script** in `layout.tsx`: stored
  `localStorage.theme` wins; otherwise **light** (not OS-following).
- `ThemeToggle` (`components/theme-toggle.tsx`) flips the class via `lib/theme.ts`.

**Never hardcode hex in components.** Use the token classes. Raw color lives
only in `globals.css` (the variable definitions), the two OG image files
(`next/og` runs outside the CSS pipeline), and the one qualitative regime
palette in `stress-compare-chart.tsx`.

## Tokens

Names (same in both themes; values differ):

- Text: `ink` (#171717 light / #FAFAFA dark) / `ink-muted` (#737373 /
  warm #B3ACA8) / `ink-subtle`.
- Surfaces: `canvas` (warm white #FDFDFC light / warm near-black #151414
  dark) / `canvas-alt` (the warm tint band #F9F7F6 / #191817) /
  `canvas-card` (pure white #FFFFFF / #1A1A1A). Cards sit on `canvas-card`
  and are defined by hairlines, not shadows.
- Borders: `line` (#E5E5E5 / cream at 12.5% alpha) / `line-strong` /
  `line-warm` (#F0E3DE, warm hairline for warm panels).
- Accent: `brand` / `accent` (aliases) — **vivid orange #FF5E1F**, the one
  accent. `accent-hover` (#FF7038) is the pill hover fill. **`accent-muted`
  (#BF4C14) is the only orange allowed for small text on light surfaces** —
  the bright orange fails AA there. On dark, bright orange text is fine.
  `spring` still aliases brand for legacy call sites.
- `cream` (#F0E3DE on dark, ink on light): emphasis text inside dark
  panels and the footer — big headlines and stat values.
- Semantic (P&L — true green / true red, never brand-adjacent orange):
  `success` (#008A5C / #00BD7D), `danger` (#D92D20 / #F4756A), `warn`.
  `term-green` / `term-amber` alias these for small status dots.
- Category hues, sparing: `cat-blue` (#0A95FF), `cat-green` (#00BD7D) —
  used to color-code the audience-split cards, nothing else so far.
- `--dot`: the dot-grid decor color (#EBEBEB light, warm-cream alpha dark).

There is **no decorative gradient token**. The retired `bg-brand-gradient` /
`bg-hero-wash` keys are kept as flat fills. The only intentional gradients
are chart area fills and the dot-grid's edge fade mask.

Elevation: `shadow-soft` is near-flat (hairlines carry the structure);
`shadow-soft-lg` is for the rare floating element (hero screenshot, nav
dropdown panels).

## Typography

Two faces plus a mono, mirroring the reference's display/body split:

- **Display** (`.display`, **Schibsted Grotesk**, `--font-display`): all
  headlines. Weight 500–600, tracking −0.02em, line-height 1.06. Redefining
  `.display` re-skins every heading. Deliberately not Inter.
- **Sans** (`--font-sans`, **Instrument Sans**): body, UI, buttons, labels.
- **Lede** (`.lede`): calm sub-headline / intro paragraphs, sans weight 400.
- **Mono** (`--font-mono`, **DM Mono**, weights 300/400/500 — a static
  Google font, so `next/font` needs the explicit weight list): numeric and
  tabular data via `.nums`, tickers, hashes, paths. **Not** on headings.

Eyebrows use `.kicker` — **neutral muted**, uppercase, tracked; orange is
saved for CTAs and links (`.kicker-accent` exists for the rare orange
eyebrow). Quiet labels and table headers use `.label`. The wordmark uses
`.brand-text`.

## Shape, spacing, motion

- **Radius scale** (reference register): `sm 2 / DEFAULT 4 / md 6 / lg 8 /
  xl 12 / 2xl 16 / 3xl 24`, `full` for pills. Cards are `rounded-xl` (12px),
  inputs `rounded-lg` (8px), chart tooltips `rounded-lg`, large inset panels
  `rounded-2xl`/`rounded-3xl`.
- **Pills are the rule for actions.** Every `Button` variant is
  `rounded-full`: `primary` is the **orange pill** (`bg-accent text-brand-fg
  hover:bg-accent-hover`; white-on-orange is held to button-size semibold
  text only), `secondary`/`outline` are bordered neutral pills, plus `ghost`
  and `link` (`link` uses `accent-muted`). Small chips (presets, tabs,
  banner tags, chart ranges) are pills too.
- **Cards.** `rounded-xl border border-line bg-canvas-card` (the `Card`
  primitive / `.panel` class), hairline-defined, near-flat shadow.
- **`.panel-inset`** is the signature full-bleed device: a section inset as a
  large rounded panel with a small gutter of page background showing around
  it (`mx-2 rounded-2xl md:mx-3 md:rounded-3xl overflow-hidden`). Combine
  with `dark bg-canvas` for the warm-dark contrast bands on light pages.
- **Section rhythm.** Light pages throughout; contrast comes from dark inset
  panels and `canvas-alt` warm-tint bands, separated by `border-line`
  hairlines. The footer is always dark.
- **Decor:** `.dot-grid` — a faint radial-dot grid, edge-faded via mask, on
  the hero and dark CTA panels only. Restrained.
- **Motion:** one orchestrated `.rise` stagger on the hero; slow
  `.fade-in-section` (~1.8s, `both` fill) entrances on major landing
  sections; micro-motion elsewhere stays subtle. `prefers-reduced-motion`
  is handled globally in `globals.css`.
- **Choreography (2026-06 craft pass):** `<Reveal stagger>` upgrades a
  section from a single-block rise to internal choreography: children
  tagged `data-rv` play the rise individually, offset via an inline
  `--rv-d` custom property (see `.rv-go` in `globals.css`). Same fail-safe
  contract as `Reveal`: no JavaScript means nothing ever hides. Pair with
  `.rule-draw` (hairlines that draw left-to-right inside a revealed group)
  and `AnimatedNumber` (`ui/animated-number.tsx`: stats count up from zero
  on first view; the server renders the real final value, so crawlers,
  no-JS, and reduced-motion all see the true figure).
- **Drafting details:** the landing's signature micro-motif is the
  measured-artifact register. `CornerTicks` (`ui/corner-ticks.tsx`) puts
  four hairline crosshairs on the corners of a framed element (crop-mark
  style; host needs `relative`, plus `group` for the orange hover accent;
  keep the marks outside any `overflow-hidden` frame). `.ruler` is a
  hairline tick strip (minor/major ticks in the line tokens, edge-faded);
  like `.dot-grid` it is a pattern primitive, not a color gradient.
  Chapter sections open with an index numeral + short drawn dash + kicker
  (`IndexKicker` in the landing page). Use all of these sparingly; they
  are seasoning, not structure.
- **Interactive states:** every `Button` ships press physics from the base
  (1px hover lift on filled/bordered pills, a quick `scale(0.97)` dip on
  press); `.card-hover` gives interactive cards the quiet lift (hairline
  darkens, 3px rise, `shadow-soft-lg`); `.nav-underline` is the editorial
  underline for header/footer links (draws in from the left, exits right);
  `.shine-hover` is the single-run, single-hue wordmark sweep (footer).
  Arrow-in-CTA: `ArrowRight` at `h-4 w-4` nudging `translate-x-0.5` on
  `group-hover`. Dropdown panels enter with origin-aware scale + translate
  (200ms), never a bare opacity flip.
- **Header:** transparent over the top of the page, gains `bg-canvas/90
  backdrop-blur` + hairline once scrolled (`site-header-nav.tsx`, client).
  Dropdown panels are white hairline `rounded-xl` cards. The slim top strip
  keeps the pre-license note always visible.
- **Footer:** always-dark mega footer at `container-hero` width
  (`max-w-[1480px]`): big cream wordmark, the honest platform counts, link
  columns, built-on marks, disclaimer.
- **Data as tables** still holds for dense data: league tables (column
  header in `.label`, rows `divide-y divide-line`, numbers `.nums`),
  tear-sheet ledgers, the marketplace's hairline rows.

## Charts, mockups & real screenshots

Hand-rolled SVG (no charting lib). Colors from CSS variables via
`currentColor` / `stroke-*` / `fill-*` — never raw hex. Equity curves use
`success`/`danger` by direction. The one sanctioned raw-hex palette is the
qualitative regime palette in `stress-compare-chart.tsx`; it deliberately
contains **no orange** (orange belongs to the brand accent now). Small
glyphs live in `components/landing/mockups.tsx`.

**The prominent landing visuals are REAL screenshots of the app** — the hero
`BrowserShot` and the `ShotCarousel` (the honest stand-in for a
customer-stories slider). They live in `apps/web/public/shots/` (`profile`,
`marketplace`, `leaderboard`, `stress`, `verify`). To regenerate after a UI
change: seed demo data (`pnpm seed:trader -- --rebuild`), run the app,
capture each page with headless Chrome at `--force-device-scale-factor=2`,
and crop the marketing chrome above the page content (recompute the crop
height against the current header: slim strip + nav row, ~200px at 2×).
Capture marketplace with `?q=demo` so seeded demo traders fill the frame.
The shots include the DEMO banner on purpose (honest).

## Honesty guardrails (override "match the reference")

We are pre-launch and pre-license. **Do not** add client logo walls,
customer testimonials, or invented stat cards to mimic the reference —
replace those slots with honest content (real platform counts, the
verifiable tech stack, real product screenshots). The landing's
stories-carousel slot is filled with real captures; the stats are live
counts from the database. Keep the **DEMO** marker on any seeded-data
surface and the pre-license status visible. No em dashes in user-facing
copy. Trust is the product.

## OG images

The two `opengraph-image.tsx` files (root and `t/[slug]`) deliberately stay
on the **warm-dark** palette (#151414 bg, #FAFAFA/#F0E3DE text, #FF5E1F
accent, #00BD7D/#F4756A for P&L) even though the site is light-first — dark
cards read better in social feeds. They hardcode hex because `next/og`
renders outside the CSS pipeline; keep them in sync with the dark tokens.

## Adding a surface

Reach for the existing primitives (`Button`, `Card`, `Input`,
`ProductWindow`, `.display`, `.lede`, `.nums`, `.kicker`, `.label`,
`.panel-inset`, `.dot-grid`, `.container-wide`/`-narrow`/`-hero`) and token
classes. A new page should need no new colors. Light is the default; use a
`dark` wrapper only for an intentional contrast panel. Keep mono confined to
data, orange text on light surfaces to `accent-muted`, and white-on-orange
to pill buttons.

## Rollout status

Foundation, primitives, header/footer, landing, marketing pages
(how-it-works, about, press, marketplace, leaderboard), and the app-surface
sweep (radii, chips, links, chart palette) shipped 2026-06 in the
cloudflare-reference rebuild. The screenshots in `public/shots/` must be
regenerated whenever marketing-visible surfaces change. App pages
(dashboard, paper, admin, auth) inherit tokens and primitives; tighten them
surface-by-surface as you touch them, holding to the rules above.
