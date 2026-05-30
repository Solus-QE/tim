import Link from 'next/link';

/**
 * The "seeded demo profile" banner shown on any surface that renders a
 * demo-seeded trader (`isDemoSeed === true`). Extracted from the trader
 * profile page so the trader profile, the stress page, and the stress
 * comparison page all render the exact same synthetic-data label — a visitor
 * landing directly on a demo trader's stress URL must still see it.
 *
 * Renders the same full-width bordered strip the profile page used inline; the
 * caller is responsible for only mounting it when `trader.isDemoSeed` is true.
 */
export function DemoSeedBanner() {
  return (
    <div className="border-b border-line">
      <div className="container-wide py-3 text-xs italic text-ink-muted flex items-center justify-between flex-wrap gap-2">
        <span>
          Seeded demo profile. Trades are synthetic; the hash chain — and your
          ability to re-derive it — are real.
        </span>
        <Link
          href="/how-it-works"
          className="text-ink-muted hover:text-ink underline underline-offset-4 decoration-line"
        >
          how verification works
        </Link>
      </div>
    </div>
  );
}
