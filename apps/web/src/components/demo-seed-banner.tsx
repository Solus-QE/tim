import Link from 'next/link';

/**
 * The "seeded demo profile" banner shown on any surface that renders a
 * demo-seeded trader (`isDemoSeed === true`). Kept deliberately visible, a
 * visitor landing directly on a demo trader's URL must still see that the
 * performance is synthetic.
 */
export function DemoSeedBanner() {
  return (
    <div className="border-b border-warn/20 bg-warn/[0.07]">
      <div className="container-wide flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs text-ink-muted">
        <span className="flex items-center gap-2">
          <span className="rounded-full border border-warn/40 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-warn">
            Demo
          </span>
          Seeded demo profile. Trades are synthetic; the hash chain, and your
          ability to re-derive it, are real.
        </span>
        <Link
          href="/how-it-works"
          className="font-medium text-ink-muted underline underline-offset-4 hover:text-ink"
        >
          How verification works
        </Link>
      </div>
    </div>
  );
}
