import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-ink/10 bg-canvas-alt">
      <div className="container-wide py-10 text-sm text-ink-muted">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <p className="font-semibold text-ink mb-2">tim</p>
            <p className="text-ink-muted leading-relaxed max-w-md">
              A US marketplace connecting profitable algorithmic traders with accredited
              investors through separately managed accounts.
            </p>
          </div>
          <div>
            <p className="font-semibold text-ink mb-2">Product</p>
            <ul className="space-y-1.5">
              <li>
                <Link href="/marketplace" className="hover:text-ink">
                  Marketplace
                </Link>
              </li>
              <li>
                <Link href="/leaderboard" className="hover:text-ink">
                  Leaderboard
                </Link>
              </li>
              <li>
                <Link href="/how-it-works" className="hover:text-ink">
                  How it works
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-ink mb-2">Legal</p>
            <ul className="space-y-1.5">
              <li>
                <Link href="/legal/regulatory" className="hover:text-ink">
                  Regulatory status
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-10 border-t border-ink/10 pt-6 text-xs text-ink-subtle leading-relaxed">
          <p>
            <strong>Important.</strong> tim is in alpha and is not currently a registered
            investment adviser. We are not soliciting or accepting capital. Past performance
            does not guarantee future results. Investments involve risk of loss. Demo trader
            profiles use seeded synthetic data and are clearly marked.
          </p>
          <p className="mt-2">© {new Date().getFullYear()} tim. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
