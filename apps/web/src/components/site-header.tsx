import Link from 'next/link';
import { getSession } from '@/lib/auth';
import { SignOutButton } from './sign-out-button';

export async function SiteHeader() {
  const session = await getSession();
  return (
    <header className="border-b border-ink/10 bg-canvas">
      <div className="container-wide flex h-16 items-center justify-between">
        <Link href="/" className="flex items-center gap-2 group">
          <Logo />
          <span className="font-semibold tracking-tight text-lg">tim</span>
          <span className="text-xs text-ink-subtle ml-1 group-hover:text-ink transition-colors">
            (alpha)
          </span>
        </Link>
        <nav className="flex items-center gap-1 md:gap-4 text-sm">
          <Link
            href="/marketplace"
            className="px-3 py-1.5 rounded text-ink-muted hover:text-ink hover:bg-canvas-alt transition-colors"
          >
            Marketplace
          </Link>
          <Link
            href="/leaderboard"
            className="px-3 py-1.5 rounded text-ink-muted hover:text-ink hover:bg-canvas-alt transition-colors"
          >
            Leaderboard
          </Link>
          <Link
            href="/how-it-works"
            className="px-3 py-1.5 rounded text-ink-muted hover:text-ink hover:bg-canvas-alt transition-colors"
          >
            How it works
          </Link>
          {session ? (
            <>
              <Link
                href="/dashboard"
                className="px-3 py-1.5 rounded text-ink-muted hover:text-ink hover:bg-canvas-alt transition-colors"
              >
                Dashboard
              </Link>
              {session.user.role === 'admin' && (
                <Link
                  href="/admin/traders"
                  className="px-3 py-1.5 rounded text-accent hover:bg-accent/10 transition-colors font-medium"
                >
                  Admin
                </Link>
              )}
              <SignOutButton />
            </>
          ) : (
            <Link
              href="/sign-in"
              className="px-3 py-1.5 rounded text-accent hover:underline transition-colors font-medium"
            >
              Sign in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect width="24" height="24" rx="4" fill="#0E3B6B" />
      <path
        d="M5 16.5L9 12L13 14.5L19 7"
        stroke="#FAFAF9"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
