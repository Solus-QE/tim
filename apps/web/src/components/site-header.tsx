import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { loadPlatformStats } from '@/lib/traders';
import { prisma } from '@/lib/db';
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
  const traderProfile = session?.user
    ? await prisma.traderProfile.findUnique({ where: { userId: session.user.id }, select: { id: true } })
    : null;
  const isTrader = !!traderProfile;

  return (
    <header className="dark sticky top-0 z-50 bg-canvas/80 backdrop-blur-xl">
      {/* Slim announcement bar (V7's top strip). */}
      <div className="border-b border-line/60">
        <Link
          href="/how-it-works"
          className="container-wide flex h-9 items-center justify-center gap-2 text-[12px] text-ink-muted transition-colors hover:text-ink"
        >
          <span className="rounded-full border border-line px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink">
            New
          </span>
          <span className="truncate">Paper-trading mirror is live. See how verification works</span>
          <span aria-hidden>→</span>
        </Link>
      </div>

      <div className="container-wide flex h-16 items-center justify-between gap-4">
        <Link href="/" className="shrink-0">
          <span className="brand-text text-xl text-ink">Sisul</span>
        </Link>

        <nav className="hidden items-center gap-8 md:flex">
          <NavLink href="/marketplace">Marketplace</NavLink>
          <NavLink href="/leaderboard">Leaderboard</NavLink>
          <NavLink href="/how-it-works">How it works</NavLink>
          <NavLink href="/about">Company</NavLink>
          {session && <NavLink href="/dashboard">Dashboard</NavLink>}
          {isTrader && <NavLink href="/dashboard/paper">Paper</NavLink>}
          {isAdmin && <NavLink href="/admin/traders">Admin</NavLink>}
        </nav>

        <div className="flex items-center gap-3">
          <ThemeToggle className="border-line" />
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
                className="hidden text-sm font-medium text-ink-muted transition-colors hover:text-ink sm:inline-block"
              >
                Log in
              </Link>
              <Button asChild size="sm" variant="primary" className="hidden sm:inline-flex">
                <Link href="/marketplace">Get started</Link>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Hairline carries the live counts, quietly. */}
      <div className="border-t border-line/60">
        <div className="container-wide flex h-8 items-center gap-x-3 overflow-hidden whitespace-nowrap text-[11px] text-ink-subtle">
          <span className="flex items-center gap-1.5 font-medium uppercase tracking-[0.1em] text-ink-muted">
            <span className="dot rounded-full bg-term-amber" />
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
      className="text-sm font-medium text-ink-muted transition-colors hover:text-ink"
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
        {value === undefined ? '-' : value.toLocaleString()}
      </span>
    </span>
  );
}
