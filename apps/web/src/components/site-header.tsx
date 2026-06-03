import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { loadPlatformStats } from '@/lib/traders';
import { Button } from './ui/button';
import { SignOutButton } from './sign-out-button';
import { ThemeToggle } from './theme-toggle';

export async function SiteHeader() {
  const session = await getSession();
  let stats: Awaited<ReturnType<typeof loadPlatformStats>> | null = null;
  try {
    stats = await loadPlatformStats();
  } catch {
    stats = null;
  }
  const isAdmin = session?.user.role === 'admin';

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-canvas/90 backdrop-blur-md">
      <div className="container-wide flex h-16 items-center justify-between gap-4">
        <Link href="/" className="shrink-0">
          <span className="brand-text text-xl text-ink">Sisul</span>
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          <NavLink href="/marketplace">Marketplace</NavLink>
          <NavLink href="/leaderboard">Leaderboard</NavLink>
          <NavLink href="/how-it-works">How it works</NavLink>
          {session && <NavLink href="/dashboard">Dashboard</NavLink>}
          {session && <NavLink href="/dashboard/paper">Paper</NavLink>}
          {isAdmin && <NavLink href="/admin/traders">Admin</NavLink>}
        </nav>

        <div className="flex items-center gap-4">
          <ThemeToggle />
          {session ? (
            <>
              <Link
                href="/dashboard/security"
                className="hidden text-sm font-medium text-ink-muted transition-colors hover:text-ink sm:inline-block"
              >
                Account
              </Link>
              <SignOutButton variant="outline" />
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="hidden text-sm font-semibold text-ink-muted transition-colors hover:text-ink sm:inline-block"
              >
                Sign in
              </Link>
              <Button asChild size="sm" variant="primary" className="hidden sm:inline-flex">
                <Link href="/marketplace">Browse traders</Link>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Newspaper-style status rule — regulatory note left, live counts right. */}
      <div className="border-t border-line bg-canvas-alt">
        <div className="container-wide flex h-8 items-center gap-x-3 overflow-hidden whitespace-nowrap text-[11px] text-ink-subtle">
          <span className="flex items-center gap-1.5 font-medium uppercase tracking-[0.1em] text-ink-muted">
            <span className="dot bg-term-amber" />
            Pre-license
          </span>
          <span className="hidden text-ink-subtle sm:inline">· no capital deployed</span>
          <span className="ml-auto flex items-center gap-x-3 md:gap-x-5">
            <Tick label="Verified" value={stats?.verifiedTraderCount} />
            <Tick label="Chain trades" value={stats?.chainTradeCount} />
            <Tick label="BTC anchors" value={stats?.anchorCount} />
          </span>
        </div>
      </div>
    </header>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="border-b-2 border-transparent py-0.5 text-sm font-medium text-ink-muted transition-colors hover:border-ink/30 hover:text-ink"
    >
      {children}
    </Link>
  );
}

function Tick({ label, value }: { label: string; value: number | undefined }) {
  return (
    <span className="hidden items-baseline gap-1.5 sm:inline-flex">
      <span className="uppercase tracking-[0.08em]">{label}</span>
      <span className="nums font-semibold text-ink-muted">
        {value === undefined ? '—' : value.toLocaleString()}
      </span>
    </span>
  );
}
