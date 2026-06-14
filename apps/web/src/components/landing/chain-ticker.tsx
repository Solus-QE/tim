import Link from 'next/link';
import { shortHash } from '@/lib/utils';
import type { ChainTickerEntry } from '@/lib/traders';

/**
 * A thin strip of the latest real verification anchors, rendered as mono
 * drafting annotation between the hero and the mechanism. Honest data as
 * texture: every root, timestamp, and chain head comes straight from the
 * database, and each entry links to the proof at /verify/[slug]. Renders
 * nothing when no anchors exist; a fake or empty strip would defeat the
 * point. Static (no marquee), so reduced motion needs no special case.
 */
export function ChainTicker({ entries }: { entries: ChainTickerEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <div className="border-y border-line">
      <div className="container-wide overflow-x-auto scrollbar-hide">
        <ul
          aria-label="Latest verification anchors"
          className="nums flex items-baseline gap-x-10 whitespace-nowrap py-3 text-[11px] tracking-tight text-ink-subtle"
        >
          <li aria-hidden className="label shrink-0">
            anchors
          </li>
          {entries.map((e) => (
            <li key={`${e.publicSlug}-${e.rootHash}`} className="shrink-0">
              <Link
                href={`/verify/${e.publicSlug}`}
                className="flex items-baseline gap-2 transition-colors duration-200 hover:text-ink-muted"
              >
                <span className="text-ink-muted">{e.publicSlug}</span>
                <span>root {shortHash(e.rootHash)}</span>
                <span aria-hidden>·</span>
                <span>{e.anchoredAt.toISOString().slice(0, 10)}</span>
                <span aria-hidden>·</span>
                <span>head #{e.tradeRangeEnd}</span>
                <span aria-hidden>·</span>
                <span>{e.confirmed ? 'btc confirmed' : 'btc pending'}</span>
                {e.isDemoSeed && (
                  <span className="font-semibold text-warn">DEMO</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
