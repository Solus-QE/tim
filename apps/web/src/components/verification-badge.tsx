import Link from 'next/link';
import { shortHash } from '@/lib/utils';

type Props = {
  isValid: boolean;
  chainLength: number;
  rootHash: string;
  verifyHref: string;
};

/**
 * Trust signal that fronts every trader profile. Either we can prove the
 * chain is intact or we can't — no middle ground. Visually treated as a
 * piece of editorial metadata, not a badge.
 */
export function VerificationBadge({ isValid, chainLength, rootHash, verifyHref }: Props) {
  if (!isValid) {
    return (
      <div className="border-l-2 border-danger pl-4 py-1">
        <p className="font-medium text-danger text-sm">Chain integrity failed.</p>
        <p className="text-sm text-ink-muted mt-1">
          This trader&apos;s recorded trades no longer match their published chain. Do not
          treat any performance metric as verified.
        </p>
      </div>
    );
  }

  return (
    <div className="border-l-2 border-success/50 pl-4 py-1">
      <p className="text-sm text-ink">
        <span className="font-medium">Cryptographically verified.</span>{' '}
        <span className="text-ink-muted">
          {chainLength.toLocaleString()} trades in an unbroken hash chain.
        </span>
      </p>
      <p className="mt-1.5 text-xs text-ink-subtle nums flex items-center gap-3">
        <span>root {shortHash(rootHash)}</span>
        <Link href={verifyHref} className="text-ink-muted hover:text-ink underline-offset-4 hover:underline">
          verify independently →
        </Link>
      </p>
    </div>
  );
}
