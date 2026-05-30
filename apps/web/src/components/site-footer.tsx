import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="container-wide py-12 text-sm text-ink-muted">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-6">
            <p className="text-ink font-medium tracking-tight">tim</p>
            <p className="mt-3 max-w-sm leading-relaxed">
              A capital marketplace for the algorithmic traders the hedge funds
              won&apos;t take. Verified track records, separately managed accounts,
              performance fees only.
            </p>
          </div>
          <div className="md:col-span-2">
            <ul className="space-y-2">
              <FooterLink href="/marketplace">Marketplace</FooterLink>
              <FooterLink href="/leaderboard">Leaderboard</FooterLink>
              <FooterLink href="/how-it-works">How it works</FooterLink>
            </ul>
          </div>
          <div className="md:col-span-2">
            <ul className="space-y-2">
              <FooterLink href="/dashboard">Dashboard</FooterLink>
              <FooterLink href="/sign-in">Sign in</FooterLink>
              <FooterLink href="/about">About</FooterLink>
              <FooterLink href="/press">Press</FooterLink>
            </ul>
          </div>
          <div className="md:col-span-2">
            <ul className="space-y-2">
              <FooterLink href="/legal/regulatory">Regulatory status</FooterLink>
              <FooterLink href="/legal/security">Security</FooterLink>
            </ul>
          </div>
        </div>
        <div className="mt-12 pt-6 border-t border-line text-xs text-ink-subtle leading-relaxed flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <p className="max-w-3xl">
            tim is pre-launch and pre-license. Not currently a registered investment
            adviser, not soliciting or accepting capital. Past performance does not
            guarantee future results. Investments involve risk of loss. Demo trader
            profiles use seeded synthetic data and are marked accordingly.
          </p>
          <p className="shrink-0 nums text-ink-subtle">© {new Date().getFullYear()}</p>
        </div>
      </div>
    </footer>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="text-ink-muted hover:text-ink transition-colors">
        {children}
      </Link>
    </li>
  );
}
