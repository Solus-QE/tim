import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-canvas-alt">
      <div className="container-wide py-14 text-sm text-ink-muted">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-6">
            <Link href="/">
              <span className="brand-text text-xl text-ink">Sisul</span>
            </Link>
            <p className="lede mt-4 max-w-sm text-[15px] text-ink-muted">
              A capital marketplace for the algorithmic traders the hedge funds
              won&apos;t take. Verified track records, separately managed accounts,
              performance fees only.
            </p>
          </div>
          <FooterCol title="Product">
            <FooterLink href="/marketplace">Marketplace</FooterLink>
            <FooterLink href="/leaderboard">Leaderboard</FooterLink>
            <FooterLink href="/how-it-works">How it works</FooterLink>
          </FooterCol>
          <FooterCol title="Company">
            <FooterLink href="/dashboard">Dashboard</FooterLink>
            <FooterLink href="/sign-in">Sign in</FooterLink>
            <FooterLink href="/about">About</FooterLink>
            <FooterLink href="/press">Press</FooterLink>
          </FooterCol>
          <FooterCol title="Legal">
            <FooterLink href="/legal/regulatory">Regulatory status</FooterLink>
            <FooterLink href="/legal/security">Security</FooterLink>
          </FooterCol>
        </div>
        <div className="mt-12 flex flex-col gap-4 border-t border-line pt-6 text-xs leading-relaxed text-ink-subtle md:flex-row md:items-start md:justify-between">
          <p className="max-w-3xl">
            Sisul is pre-launch and pre-license. Not currently a registered investment
            adviser, not soliciting or accepting capital. Past performance does not
            guarantee future results. Investments involve risk of loss. Demo trader
            profiles use seeded synthetic data and are marked accordingly.
          </p>
          <p className="nums shrink-0">© {new Date().getFullYear()}</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="md:col-span-2">
      <p className="label mb-3">{title}</p>
      <ul className="space-y-2.5 text-[13px]">{children}</ul>
    </div>
  );
}

function FooterLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="text-ink-muted transition-colors hover:text-ink">
        {children}
      </Link>
    </li>
  );
}
