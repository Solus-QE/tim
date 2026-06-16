/**
 * Page-load intro (monopo register): from black, a single warm point of light
 * appears center and blooms outward as the black curtain fades to reveal the
 * dark liquid hero beneath — the way monopo.vn ignites from a point of light into
 * its liquid field (NOT a white spinner). The hero statement is timed to rise in
 * as this clears (see `INTRO` in hero-photo.tsx + `.preloader` in globals.css).
 *
 * Pure CSS (no client JS): the markup ships in the server HTML so it covers the
 * first paint, then the bloom + fade run on a timer and the curtain disables
 * itself (visibility:hidden + pointer-events:none via the forwards fill). It
 * lives in the marketing layout, which Next keeps mounted across client
 * navigations, so it plays only on a real document load / refresh. Under
 * prefers-reduced-motion the global duration override collapses every step so the
 * curtain is gone almost instantly. aria-hidden throughout.
 */
export function Preloader() {
  return (
    <div aria-hidden className="preloader">
      <span className="preloader__seed" />
    </div>
  );
}
