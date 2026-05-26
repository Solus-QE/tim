import Link from 'next/link';

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-canvas-alt/50">
      <div className="container-wide py-14 text-sm text-ink-muted">
        <div className="grid gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <div className="flex items-center gap-2.5">
              <Logo />
              <span className="font-semibold tracking-tight text-ink text-base">tim</span>
            </div>
            <p className="mt-4 text-ink-muted leading-relaxed max-w-sm">
              A US marketplace connecting profitable algorithmic traders with accredited
              investors through separately managed accounts.
            </p>
          </div>
          <div className="md:col-span-3">
            <p className="font-medium text-ink mb-3 text-xs uppercase tracking-wider">
              Product
            </p>
            <ul className="space-y-2">
              <FooterLink href="/marketplace">Marketplace</FooterLink>
              <FooterLink href="/leaderboard">Leaderboard</FooterLink>
              <FooterLink href="/how-it-works">How it works</FooterLink>
            </ul>
          </div>
          <div className="md:col-span-2">
            <p className="font-medium text-ink mb-3 text-xs uppercase tracking-wider">
              Account
            </p>
            <ul className="space-y-2">
              <FooterLink href="/dashboard">Dashboard</FooterLink>
              <FooterLink href="/sign-in">Sign in</FooterLink>
            </ul>
          </div>
          <div className="md:col-span-2">
            <p className="font-medium text-ink mb-3 text-xs uppercase tracking-wider">
              Legal
            </p>
            <ul className="space-y-2">
              <FooterLink href="/legal/regulatory">Regulatory status</FooterLink>
            </ul>
          </div>
        </div>
        <div className="mt-14 pt-6 border-t border-line text-xs text-ink-subtle leading-relaxed flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <p className="max-w-3xl">
            <span className="text-ink/80 font-medium">Important. </span>tim is in alpha and is
            not currently a registered investment adviser. We are not soliciting or accepting
            capital. Past performance does not guarantee future results. Investments involve
            risk of loss. Demo trader profiles use seeded synthetic data and are clearly
            marked.
          </p>
          <p className="shrink-0 nums text-ink-subtle">© {new Date().getFullYear()} tim</p>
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

function Logo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect width="24" height="24" rx="6" fill="#5B9BFF" fillOpacity="0.15" />
      <rect width="24" height="24" rx="6" stroke="#5B9BFF" strokeOpacity="0.4" />
      <path
        d="M5 16.5L9 12L13 14.5L19 7"
        stroke="#5B9BFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
