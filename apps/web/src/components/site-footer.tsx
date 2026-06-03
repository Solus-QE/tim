import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="term-rule" aria-hidden />
      <div className="container-wide py-12 text-sm text-ink-muted">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-6">
            <p className="flex items-center gap-2 font-mono tracking-tight text-ink">
              <span className="dot bg-term-green" />
              <span className="font-semibold">SISUL</span>
            </p>
            <p className="mt-3 max-w-sm leading-relaxed">
              A capital marketplace for the algorithmic traders the hedge funds
              won&apos;t take. Verified track records, separately managed accounts,
              performance fees only.
            </p>
          </div>
          <FooterCol>
            <FooterLink href="/marketplace">marketplace</FooterLink>
            <FooterLink href="/leaderboard">leaderboard</FooterLink>
            <FooterLink href="/how-it-works">how_it_works</FooterLink>
          </FooterCol>
          <FooterCol>
            <FooterLink href="/dashboard">dashboard</FooterLink>
            <FooterLink href="/sign-in">sign_in</FooterLink>
            <FooterLink href="/about">about</FooterLink>
            <FooterLink href="/press">press</FooterLink>
          </FooterCol>
          <FooterCol>
            <FooterLink href="/legal/regulatory">regulatory_status</FooterLink>
            <FooterLink href="/legal/security">security</FooterLink>
          </FooterCol>
        </div>
        <div className="mt-12 flex flex-col gap-4 border-t border-line pt-6 text-xs leading-relaxed text-ink-subtle md:flex-row md:items-start md:justify-between">
          <p className="max-w-3xl font-mono">
            Sisul is pre-launch and pre-license. Not currently a registered investment
            adviser, not soliciting or accepting capital. Past performance does not
            guarantee future results. Investments involve risk of loss. Demo trader
            profiles use seeded synthetic data and are marked accordingly.
          </p>
          <p className="nums shrink-0 text-ink-subtle">© {new Date().getFullYear()}</p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ children }: { children: React.ReactNode }) {
  return (
    <div className="md:col-span-2">
      <ul className="space-y-2 font-mono text-[13px]">{children}</ul>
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
