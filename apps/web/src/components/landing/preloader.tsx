/**
 * Page-load intro (no spinner): a black curtain on which the "Sisul" wordmark
 * mask-reveals (rises from behind a clip), holds a beat, then the whole curtain
 * lifts up to unveil the dark liquid hero beneath — an editorial curtain-lift,
 * not a loading circle. The hero statement is timed to rise in as the curtain
 * clears (see `INTRO` in hero-photo.tsx + `.preloader*` in globals.css).
 *
 * Pure CSS (no client JS): the markup ships in the server HTML so it covers the
 * first paint, then the wordmark rises and the curtain lifts on a timer, leaving
 * itself off-screen + click-through via the forwards fill. It lives in the
 * marketing layout, which Next keeps mounted across client navigations, so it
 * plays only on a real document load / refresh. Under prefers-reduced-motion the
 * global duration override collapses every step so the curtain clears almost
 * instantly. aria-hidden throughout.
 */
export function Preloader() {
  return (
    <div aria-hidden className="preloader">
      <span className="preloader__word">
        <span className="preloader__word-inner">Sisul</span>
      </span>
    </div>
  );
}
