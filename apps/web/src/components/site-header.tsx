import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { loadPlatformStats } from '@/lib/traders';
import { SignOutButton } from './sign-out-button';

export async function SiteHeader() {
  const session = await getSession();
  let stats: Awaited<ReturnType<typeof loadPlatformStats>> | null = null;
  try {
    stats = await loadPlatformStats();
  } catch {
    stats = null;
  }

  return (
    <header className="border-b border-line bg-canvas">
      <div className="container-wide flex h-14 items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 font-mono text-sm tracking-tight text-ink"
        >
          <span className="dot bg-term-green shadow-[0_0_6px_rgba(143,181,115,0.7)]" />
          <span className="font-semibold">SISUL</span>
          <span className="hidden text-ink-subtle sm:inline">// algo-trader capital</span>
        </Link>
        <nav className="flex items-center gap-5 font-mono text-[13px] md:gap-6">
          <NavLink href="/marketplace">marketplace</NavLink>
          <NavLink href="/leaderboard">leaderboard</NavLink>
          <NavLink href="/how-it-works">how_it_works</NavLink>
          {session ? (
            <>
              <NavLink href="/dashboard">dashboard</NavLink>
              <NavLink href="/dashboard/paper">paper</NavLink>
              <NavLink href="/dashboard/security">security</NavLink>
              {session.user.role === 'admin' && (
                <>
                  <CmdLink href="/admin/traders">admin/traders</CmdLink>
                  <CmdLink href="/admin/investors">admin/investors</CmdLink>
                  <CmdLink href="/admin/subscriptions">admin/waitlist</CmdLink>
                </>
              )}
              <SignOutButton />
            </>
          ) : (
            <Link
              href="/sign-in"
              className="text-ink transition-colors hover:text-ink-muted"
            >
              sign_in
            </Link>
          )}
        </nav>
      </div>

      {/* Scan rule + live status strip — the terminal status bar. */}
      <div className="term-rule" aria-hidden />
      <div className="container-wide flex h-7 items-center gap-x-4 overflow-hidden whitespace-nowrap font-mono text-[11px] text-ink-subtle md:gap-x-6">
        <span className="flex items-center gap-1.5 text-ink-muted">
          <span className="dot animate-pulse bg-term-amber" />
          PRE-LICENSE
        </span>
        <span className="hidden text-ink-subtle sm:inline">no capital deployed</span>
        <span className="ml-auto flex items-center gap-x-4 md:gap-x-6">
          <Tick label="verified" value={stats?.verifiedTraderCount} />
          <Tick label="chain_trades" value={stats?.chainTradeCount} />
          <Tick label="btc_anchors" value={stats?.anchorCount} />
        </span>
      </div>
    </header>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="hidden text-ink-muted transition-colors hover:text-ink md:inline-block"
    >
      {children}
    </Link>
  );
}

function CmdLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="hidden text-accent/80 transition-colors hover:text-accent lg:inline-block"
    >
      {children}
    </Link>
  );
}

function Tick({ label, value }: { label: string; value: number | undefined }) {
  return (
    <span className="hidden items-baseline gap-1 sm:inline-flex">
      <span>{label}</span>
      <span className="text-ink-subtle">=</span>
      <span className="nums text-ink-muted">
        {value === undefined ? '--' : value.toLocaleString()}
      </span>
    </span>
  );
}
