/**
 * The "paper simulation" banner shown on every paper-trading surface (the
 * trader desk and investor mirror accounts). Like the demo-seed banner, the
 * caller mounts it; it carries the hard, unmissable "no real money" label the
 * regulatory posture requires.
 */
export function PaperSimBanner() {
  return (
    <div className="border-b border-warn/25 bg-warn/[0.06]">
      <div className="container-wide flex flex-wrap items-center gap-x-2 gap-y-1 py-2.5 text-xs">
        <span className="inline-flex items-center rounded-full bg-warn/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-warn">
          Paper
        </span>
        <span className="text-ink-muted">
          Paper simulation, no real money moves. Orders fill against a simulated
          market; mirrored allocations illustrate the post-license mechanic only.
        </span>
      </div>
    </div>
  );
}
