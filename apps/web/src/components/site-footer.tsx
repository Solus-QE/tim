import Link from 'next/link';
import { Button } from './ui/button';

// Always-dark footer (V7 register): it carries the `dark` scope so it reads as
// the signature charcoal block regardless of the active theme.
export function SiteFooter() {
  return (
    <footer className="dark mt-auto border-t border-line bg-canvas text-ink-muted">
      <div className="container-wide py-16">
        <div className="grid gap-12 md:grid-cols-12">
          {/* Brand + tagline + CTA */}
          <div className="md:col-span-5">
            <Link href="/">
              <span className="brand-text text-2xl text-ink">Sisul</span>
            </Link>
            <p className="lede mt-4 max-w-xs text-lg text-ink">
              A capital marketplace
              <br />
              purpose-built for verified traders.
            </p>
            <Button asChild variant="primary" size="sm" className="mt-6">
              <Link href="/marketplace">Browse traders</Link>
            </Button>
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 md:col-span-7">
            <FooterCol title="Platform">
              <FooterLink href="/marketplace">Marketplace</FooterLink>
              <FooterLink href="/leaderboard">Leaderboard</FooterLink>
              <FooterLink href="/how-it-works">How it works</FooterLink>
            </FooterCol>
            <FooterCol title="Company">
              <FooterLink href="/about">About</FooterLink>
              <FooterLink href="/press">Press</FooterLink>
            </FooterCol>
            <FooterCol title="Account">
              <FooterLink href="/sign-in">Sign in</FooterLink>
              <FooterLink href="/dashboard">Dashboard</FooterLink>
            </FooterCol>
            <FooterCol title="Legal">
              <FooterLink href="/legal/regulatory">Regulatory status</FooterLink>
              <FooterLink href="/legal/security">Security</FooterLink>
            </FooterCol>
          </div>
        </div>

        {/* Built-on marks */}
        <div className="mt-14 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-6 text-[12px] text-ink-subtle">
          <span className="label">Built on</span>
          {['Alpaca brokerage', 'SHA-256 hash chains', 'Bitcoin / OpenTimestamps', 'SEC Rule 506(c)'].map(
            (t, i) => (
              <span key={t} className="flex items-center gap-3">
                {i > 0 && <span aria-hidden>·</span>}
                <span className="font-medium text-ink-muted">{t}</span>
              </span>
            ),
          )}
        </div>

        {/* Disclaimer + copyright */}
        <div className="mt-8 flex flex-col gap-4 text-xs leading-relaxed text-ink-subtle md:flex-row md:items-start md:justify-between">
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
    <div>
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
