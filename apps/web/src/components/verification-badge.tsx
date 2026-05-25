import { ShieldCheck, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { shortHash } from '@/lib/utils';

type Props = {
  isValid: boolean;
  chainLength: number;
  rootHash: string;
  /** Where to deep-link for proof/details. */
  verifyHref: string;
};

/**
 * The trust signal that fronts every trader profile. Either we can prove
 * the chain is intact (green) or we cannot (red). No middle ground.
 */
export function VerificationBadge({ isValid, chainLength, rootHash, verifyHref }: Props) {
  if (!isValid) {
    return (
      <div className="rounded-lg border border-danger/30 bg-danger/5 p-4">
        <div className="flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-danger flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold text-danger">Chain integrity failed</p>
            <p className="text-sm text-ink-muted mt-1">
              This trader&apos;s recorded trades no longer match their published chain. Do not
              treat any performance metric as verified.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-success/30 bg-success/5 p-4">
      <div className="flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-success flex-shrink-0 mt-0.5" />
        <div className="flex-1">
          <p className="font-semibold text-success">Cryptographically verified</p>
          <p className="text-sm text-ink-muted mt-1">
            {chainLength.toLocaleString()} trades in an unbroken hash chain. Root:{' '}
            <code className="nums text-xs">{shortHash(rootHash)}</code>
            <Link href={verifyHref} className="ml-2 text-accent hover:underline">
              Verify
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
