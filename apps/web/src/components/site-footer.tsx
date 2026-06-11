import Link from 'next/link';
import { loadPlatformStats } from '@/lib/traders';
import { Button } from './ui/button';

/**
 * Always-dark mega footer: carries the `dark` scope so it renders as the
 * warm near-black block (cream emphasis, translucent warm hairlines)
 * regardless of the active theme. Hosts the honest platform counts that
 * used to sit in the header strip.
 */
export async function SiteFooter() {
  let stats: Awaited<ReturnType<typeof loadPlatformStats>> | null = null;
  try {
    stats = await loadPlatformStats();
  } catch {
    stats = null;
  }

  return (
    <footer className="dark mt-auto border-t border-line bg-canvas-deep text-ink-muted">
      <div className="container-hero py-16 md:py-24">
        {/* Top row: big cream wordmark + tagline + the honest counts. */}
        <div className="flex flex-col gap-12 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <Link href="/">
              <span className="display shine-hover text-5xl text-cream md:text-6xl">
                Sisul
              </span>
            </Link>
            <p className="lede mt-5 max-w-sm text-ink-muted">
              A capital marketplace purpose-built for verified algorithmic
              traders.
            </p>
            <Button asChild variant="primary" size="sm" className="mt-7">
              <Link href="/marketplace">Browse traders</Link>
            </Button>
          </div>

          <dl className="grid grid-cols-2 gap-x-12 gap-y-8 sm:grid-cols-4 lg:gap-x-14">
            <FooterStat label="Verified traders" value={stats?.verifiedTraderCount} />
            <FooterStat label="Chain trades" value={stats?.chainTradeCount} />
            <FooterStat label="BTC anchors" value={stats?.anchorCount} />
            <FooterStat label="Held by Sisul" value="$0" />
          </dl>
        </div>

        {/* Link columns */}
        <div className="mt-16 grid grid-cols-2 gap-8 border-t border-line pt-12 sm:grid-cols-4">
          <FooterCol title="Platform">
            <FooterLink href="/marketplace">Marketplace</FooterLink>
            <FooterLink href="/leaderboard">Leaderboard</FooterLink>
            <FooterLink href="/how-it-works">How it works</FooterLink>
          </FooterCol>
          <FooterCol title="Company">
            <FooterLink href="/about">About</FooterLink>
            <FooterLink href="/press">Press</FooterLink>
            <FooterLink href="/contact">Contact</FooterLink>
          </FooterCol>
          <FooterCol title="Account">
            <FooterLink href="/sign-in">Sign in</FooterLink>
            <FooterLink href="/dashboard">Dashboard</FooterLink>
          </FooterCol>
          <FooterCol title="Legal">
            <FooterLink href="/legal/privacy">Privacy policy</FooterLink>
            <FooterLink href="/legal/terms">Terms of use</FooterLink>
            <FooterLink href="/legal/regulatory">Regulatory status</FooterLink>
            <FooterLink href="/legal/security">Security</FooterLink>
            <FooterLink href="/legal/accessibility">Accessibility</FooterLink>
          </FooterCol>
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

function FooterStat({
  label,
  value,
}: {
  label: string;
  value: number | string | undefined;
}) {
  return (
    <div>
      <dt className="label">{label}</dt>
      <dd className="nums mt-2 text-2xl text-cream">
        {value === undefined
          ? '-'
          : typeof value === 'number'
            ? value.toLocaleString()
            : value}
      </dd>
    </div>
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
        <span className="nav-underline">{children}</span>
      </Link>
    </li>
  );
}
