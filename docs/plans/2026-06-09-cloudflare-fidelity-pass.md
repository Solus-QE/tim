# Cloudflare-fidelity pass: animations, interactive dots, legal pages, ADA compliance

## Context

The cloudflare-reference rebuild shipped (tokens, pills, header/footer, landing, docs, screenshots), but the user wants closer 1:1 fidelity to cloudflare.com **including its animations**, plus: an interactive dot-grid that lights up around the mouse cursor, a privacy policy in the footer, ADA (WCAG 2.1 AA) compliance, and any legally required website content. Animation facts extracted from Cloudflare's live CSS: `fade-in-up` (opacity+6px rise), `float` (gentle Y float), a single-hue text shine sweep (transparent→accent→transparent layered over solid base, background-clip:text), `band-dot-pulse` (dots pulsing opacity .28→.9 with tiny drift), slow ~2s section fades, nav fades in on load, an orange text-shadow outline on a big closing headline, and an auto-advancing stories carousel with progress indicators. We adapt these patterns with original code and copy; nothing copied from Cloudflare.

Verified findings that shape the plan: light `--ink-subtle` #A3A3A3 fails contrast (~2.5:1) and is used for meaningful text (.label, table heads); light `--ink-muted` marginally fails on canvas-alt; light `--success` #008A5C fails at small text; raw `text-accent` (3:1) is used for small links on several pages (regulatory, security, verify, sign-in-form, loi, dashboard/admin); waitlist email input has no label; header dropdowns lack aria-expanded/Escape/touch support; no skip link; `<main>` has no id anywhere; token retunes will visibly change all five marketing screenshots so they must be regenerated at the end.

## Workstreams (one commit each, in order)

### 1. A11y: contrast tokens, link focus, accent-text sweep
`apps/web/src/app/globals.css`:
- Light token retunes: `--ink-subtle: 113 113 113` (#717171, ≥4.5:1 on canvas AND canvas-alt), `--ink-muted: 105 105 105` (#696969), `--success: 0 122 77` (#007A4D). Dark values unchanged (verified passing).
- Add `a:focus-visible { outline: 2px solid rgb(var(--accent-muted)); outline-offset: 2px; border-radius: 2px; }`.
- Sweep raw `text-accent` used as TEXT on light surfaces → `text-accent-muted` (legal/regulatory:85, legal/security:106, verify/[slug]:143, sign-in-form:220, loi/[id]:183, dashboard/*, admin/* — grep `text-accent[ "]`). Theme-safe: dark `--accent-muted` is already the bright orange. Drop `/80` alpha on small semantic text where found.

### 2. A11y: skip link, main ids, dropdown disclosure, form semantics
- `app/layout.tsx`: skip link as first body child (`sr-only focus:not-sr-only`, token-styled) targeting `#main`; mechanical sweep adding `id="main"` to every `<main>` (~30 files).
- `components/site-header-nav.tsx`: convert NavDropdown to stateful disclosure (APG disclosure-navigation, NOT menu roles): useState + useId, `aria-expanded`/`aria-controls`, click toggles, Escape closes + refocuses button, outside pointerdown closes, focusout-outside closes; hover open/close only under `(hover:hover) and (pointer:fine)` so touch gets click-to-open. Drive visibility from state, drop group-hover.
- `components/waitlist-form.tsx`: sr-only label for email input; `aria-pressed` on persona toggles + `role="group" aria-label`; keep persistent polite live region, errors via `role="alert"`.
- `components/sign-in-form.tsx`: `aria-pressed` on ModeButton/RolePill + group wrappers; conditional error p → `role="alert"`.
- `components/landing/chain-tamper-demo.tsx`: `aria-pressed` on TamperButton pair (live region already exists).

### 3. Landing: animation parity kit
`globals.css` additions: `@keyframes fade-in-up` + `.fade-in-up` (1.2s cubic-bezier(0.22,1,0.36,1) both); `.text-shine` (single-hue orange sweep: moving accent highlight band over solid currentColor base, background-clip:text, ~5s loop with rest; explicit reduced-motion AND `@supports not (background-clip:text)` fallbacks to plain ink); `.float-slow` (±4px, 7s alternate); `.headline-outline` (canvas-colored text with 4-direction 1px rgb(var(--brand)) text-shadow, for ONE line of the dark closing CTA); `.nav-fade-in` (600ms reuse of fade keyframes); extract `.dot-grid-mask` (the radial mask) from `.dot-grid` for reuse by the canvas.
`components/reveal.tsx` (new, client): scroll-triggered reveal that can never strand content hidden: initial state visible (SSR/no-JS paint normally); in useLayoutEffect bail permanently visible under reduced motion, else hide only if getBoundingClientRect proves below viewport, then IntersectionObserver (threshold .15) → `.fade-in-up` with optional `delay` prop.
`app/(marketing)/page.tsx`: wrap sections 2–7 in `Reveal` (replace `.fade-in-section` uses); `.text-shine` on one hero word ("verifying"); `.float-slow` on hero BrowserShot; `.headline-outline` on "Mirror everywhere." in the dark CTA. `site-header-nav.tsx`: `.nav-fade-in` on header.

### 4. Landing: interactive dot field (the mouse-lit dots)
New `components/landing/interactive-dots.tsx` (client). Canvas overlay layered ABOVE the existing CSS `.dot-grid` base (base stays SSR-painted → no pop, no hydration risk; fallback = do nothing):
- API `{ className?, density=24, radius=140 }`; renders aria-hidden pointer-events-none wrapper with the static `.dot-grid` div + a `.dot-grid-mask` canvas.
- ResizeObserver sizing, dpr cap 2, grid aligned to CSS `background-position:center` (dots at w/2+i·24, h/2+j·24).
- Reads `--dot` (whole color; canonicalize via scratch fillStyle) and `--brand` triplet from getComputedStyle(canvas) so it auto-themes in light hero and `.dark` panels; MutationObserver on html class re-reads on theme flip.
- Pointer listeners on the hosting section (canvas is inert); frame loop: per-dot target = smoothstep radial falloff, `intensity += (target-intensity)*0.12` (smooth trailing light), draw only lit dots (color lerp base→orange, alpha+radius grow with intensity). Idle band-dot-pulse parity: ~24 random dots on staggered sine phases pulsing to ~0.35.
- rAF paused via IntersectionObserver + visibilitychange + self-sleep when decayed; fully inert under prefers-reduced-motion or pointer:coarse (static CSS grid stands alone), with live media-query upgrade/downgrade.
- Wire into the two dot-grid sites in `(marketing)/page.tsx` (hero + dark CTA panel).

### 5. Landing: carousel autoplay + APG semantics
`components/landing/shot-carousel.tsx`: auto-advance every 6.5s with full WCAG 2.2.2 stop/pause matrix: pause on pointerenter/focusin/offscreen/document.hidden; permanent stop on any manual nav (prev/next, indicator, wheel/touch/pointerdown scroll); visible pause/play button (APG labels "Stop/Start automatic slide show"), hidden under reduced motion (no autoplay there at all). APG grouped-carousel variant (NOT tablist, the scroller shows slide peeks): container `role="group" aria-roledescription="carousel" aria-label`; slides `role="group" aria-roledescription="slide" aria-label="N of 5"`; slides wrapper `aria-live` off while rotating / polite when stopped; indicator pips per slide (`aria-label="Go to slide N: title"`, `aria-current` on active, CSS progress fill keyed to the interval for the CF look). Track live index from scrollLeft (rAF-throttled) so swipes stay in sync.

### 6. Legal pages + links
Three new pages following the `legal/regulatory/page.tsx` pattern (SiteHeader/SiteFooter, container-narrow, .label eyebrow, display h1, sections, metadata), all original copy, no em dashes:
- `app/legal/privacy/page.tsx` (CalOPPA-compliant): categories collected (account email, scrypt password hashes, AES-GCM-encrypted TOTP secrets, session records incl. IP/UA, read-only Alpaca trade history, waitlist emails+persona/source, server logs); purposes; essential-cookies-only statement (session cookie + theme localStorage; no analytics/ads/trackers → no consent banner needed); service providers; no sale/sharing; retention; security (link /legal/security); CCPA + GDPR-style rights; Do Not Track statement; under-18 prohibition; changes; effective date; contact (flag: real privacy email preferred before launch).
- `app/legal/terms/page.tsx`: acceptance, eligibility (18+, US), pre-license service description + DEMO labeling, no investment advice / no offer or solicitation, account responsibilities, acceptable use, IP, third-party services, AS-IS disclaimer, limitation of liability, indemnification, governing law `[State]` placeholder, changes, contact.
- `app/legal/accessibility/page.tsx`: WCAG 2.1 AA target, measures taken, known limitations from the audit, feedback contact, statement date.
Wiring: footer Legal column += Privacy / Terms of use / Accessibility; sign-in agree line extends to Terms + Privacy + regulatory; waitlist form gains "We use your email only as described in our Privacy Policy." line. Plain flag in the work summary: standard self-serve coverage, not legal advice; attorney review recommended before launch.

### 7. Screenshots + docs + audit fixes
- Regenerate all five `public/shots/` per docs/design.md recipe (token retunes changed gray text on every captured page): seed if needed, dev server, headless Chrome 1440x868 @2x, crop 200px, marketplace `?q=demo`.
- Update `docs/design.md`: animation kit (fade-in-up/Reveal/text-shine/float-slow/headline-outline), InteractiveDots, carousel autoplay rules, retuned token values, a11y conventions (skip link, disclosure dropdowns, focus rule), legal page set. CLAUDE.md design bullet touch-up if needed + `pnpm agent-docs:sync`.
- Fold in anything the verification pass surfaces; sync accessibility statement's known-limitations with reality.

## Verification
- `pnpm lint && pnpm typecheck && pnpm test` (incl. agent-docs:check).
- chrome-devtools MCP against dev server (web :3000, engine :8765 per .env):
  - Keyboard-only pass on `/`, `/sign-in`, `/legal/privacy`: skip link first-Tab + jumps; dropdowns Enter/Escape/outside-click with focus return; carousel fully keyboard-operable, autoplay stops after manual nav; visible focus everywhere, both themes.
  - Emulate reduced-motion (no autoplay/canvas/shine; sections never hidden) and touch (dots inert, dropdowns tap-to-open).
  - Lighthouse accessibility on `/`, `/sign-in`, `/marketplace`, `/leaderboard`, 3 legal pages → no failing audits; DevTools contrast picker spot-checks (ink-muted on canvas-alt, success at text-xs).
  - Canvas behavior: rAF halts offscreen/hidden (counter via evaluate_script); perf trace on hero shows no long tasks; pointer trail smooth.
- Confirm: DEMO banners in regenerated shots, no em dashes in new copy, no Cloudflare copy/assets, all colors via tokens.

## Key files
`apps/web/src/app/globals.css`, `app/(marketing)/page.tsx`, `app/layout.tsx`, `components/site-header-nav.tsx`, `components/landing/shot-carousel.tsx`, `components/landing/interactive-dots.tsx` (new), `components/reveal.tsx` (new), `components/waitlist-form.tsx`, `components/sign-in-form.tsx`, `components/site-footer.tsx`, `app/legal/privacy|terms|accessibility/page.tsx` (new), `docs/design.md`.
