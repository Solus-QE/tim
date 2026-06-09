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
 * chain is intact or we can't, no middle ground.
 */
export function VerificationBadge({ isValid, chainLength, rootHash, verifyHref }: Props) {
  if (!isValid) {
    return (
      <div className="flex gap-3 rounded-xl border border-danger/30 bg-danger/5 p-4">
        <ShieldIcon className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
        <div>
          <p className="text-sm font-semibold text-danger">Chain integrity failed.</p>
          <p className="mt-1 text-sm text-ink-muted">
            This trader&apos;s recorded trades no longer match their published chain. Do not
            treat any performance metric as verified.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3 rounded-xl border border-success/25 bg-success/5 p-4">
      <ShieldIcon className="mt-0.5 h-5 w-5 shrink-0 text-success" />
      <div>
        <p className="text-sm text-ink">
          <span className="font-semibold">Cryptographically verified.</span>{' '}
          <span className="text-ink-muted">
            {chainLength.toLocaleString()} trades in an unbroken hash chain.
          </span>
        </p>
        <p className="nums mt-1.5 flex items-center gap-3 text-xs text-ink-subtle">
          <span>root {shortHash(rootHash)}</span>
          <Link
            href={verifyHref}
            className="font-medium text-accent-muted underline-offset-4 hover:underline"
          >
            Verify independently →
          </Link>
        </p>
      </div>
    </div>
  );
}

function ShieldIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}
