import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { SignOutButton } from './sign-out-button';

export async function SiteHeader() {
  const session = await getSession();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/80 backdrop-blur-xl">
      <div className="container-wide flex h-16 items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 group shrink-0">
          <Logo />
          <span className="font-semibold tracking-tight text-base text-ink">tim</span>
          <span className="text-[10px] uppercase tracking-widest text-ink-subtle border border-line rounded px-1.5 py-0.5 group-hover:border-line-strong group-hover:text-ink-muted transition-colors">
            alpha
          </span>
        </Link>
        <nav className="flex items-center gap-0.5 md:gap-1 text-sm">
          <NavLink href="/marketplace">Marketplace</NavLink>
          <NavLink href="/leaderboard">Leaderboard</NavLink>
          <NavLink href="/how-it-works">How it works</NavLink>
          {session ? (
            <>
              <NavLink href="/dashboard">Dashboard</NavLink>
              {session.user.role === 'admin' && (
                <Link
                  href="/admin/traders"
                  className="ml-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-accent border border-accent/30 bg-accent/5 hover:bg-accent/10 transition-colors"
                >
                  Admin
                </Link>
              )}
              <div className="ml-1">
                <SignOutButton />
              </div>
            </>
          ) : (
            <Link
              href="/sign-in"
              className="ml-1 px-3 py-1.5 rounded-md text-sm font-medium text-accent hover:text-ink hover:bg-ink/5 transition-colors"
            >
              Sign in →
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
      className="hidden md:inline-block px-3 py-1.5 rounded-md text-ink-muted hover:text-ink hover:bg-ink/5 transition-colors text-sm"
    >
      {children}
    </Link>
  );
}

function Logo() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect width="24" height="24" rx="6" fill="#5B9BFF" fillOpacity="0.12" />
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
