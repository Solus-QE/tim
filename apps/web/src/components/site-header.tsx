import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { SignOutButton } from './sign-out-button';

export async function SiteHeader() {
  const session = await getSession();
  return (
    <header className="border-b border-line">
      <div className="container-wide flex h-14 items-center justify-between">
        <Link
          href="/"
          className="text-base font-medium tracking-tight text-ink hover:text-ink-muted transition-colors"
        >
          tim
        </Link>
        <nav className="flex items-center gap-5 md:gap-6 text-sm">
          <NavLink href="/marketplace">Marketplace</NavLink>
          <NavLink href="/leaderboard">Leaderboard</NavLink>
          <NavLink href="/how-it-works">How it works</NavLink>
          {session ? (
            <>
              <NavLink href="/dashboard">Dashboard</NavLink>
              <NavLink href="/dashboard/paper">Paper</NavLink>
              <NavLink href="/dashboard/security">Security</NavLink>
              {session.user.role === 'admin' && (
                <>
                  <Link
                    href="/admin/traders"
                    className="text-ink-muted hover:text-ink transition-colors"
                  >
                    Traders
                  </Link>
                  <Link
                    href="/admin/investors"
                    className="text-ink-muted hover:text-ink transition-colors"
                  >
                    Investors
                  </Link>
                  <Link
                    href="/admin/subscriptions"
                    className="text-ink-muted hover:text-ink transition-colors"
                  >
                    Waitlist
                  </Link>
                </>
              )}
              <SignOutButton />
            </>
          ) : (
            <Link
              href="/sign-in"
              className="text-ink hover:text-ink-muted transition-colors"
            >
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="hidden md:inline-block text-ink-muted hover:text-ink transition-colors"
    >
      {children}
    </Link>
  );
}
