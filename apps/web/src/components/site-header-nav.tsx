'use client';

import Link from 'next/link';
import * as React from 'react';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { SignOutButton } from './sign-out-button';
import { ThemeToggle } from './theme-toggle';

type MenuItem = { href: string; title: string; desc: string };

const PLATFORM: MenuItem[] = [
  {
    href: '/marketplace',
    title: 'Marketplace',
    desc: 'Browse verified algorithmic traders',
  },
  {
    href: '/leaderboard',
    title: 'Leaderboard',
    desc: 'Ranked by return, Sharpe, and drawdown',
  },
  {
    href: '/how-it-works',
    title: 'How it works',
    desc: 'Hash chains, mirroring, and fees',
  },
];

const COMPANY: MenuItem[] = [
  { href: '/about', title: 'About', desc: 'Why we are building Sisul' },
  { href: '/press', title: 'Press', desc: 'Coverage and press kit' },
  {
    href: '/legal/regulatory',
    title: 'Regulatory status',
    desc: 'Where we stand pre-license',
  },
  { href: '/legal/security', title: 'Security', desc: 'How we protect your data' },
];

/**
 * Client half of the site header: transparent over the top of the page,
 * gaining the blurred canvas background and hairline once scrolled. The
 * server shell (site-header.tsx) supplies session state.
 */
export function HeaderNav({
  isSignedIn,
  isAdmin,
}: {
  isSignedIn: boolean;
  isAdmin: boolean;
}) {
  const [scrolled, setScrolled] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'sticky top-0 z-50 transition-colors duration-200',
        scrolled
          ? 'border-b border-line bg-canvas/90 backdrop-blur-xl'
          : 'border-b border-transparent bg-transparent',
      )}
    >
      {/* Slim strip: the persistent pre-license status plus one announcement. */}
      <div className="border-b border-line/60">
        <div className="container-hero flex h-9 items-center justify-between gap-3 text-[12px] text-ink-muted">
          <span className="flex shrink-0 items-center gap-1.5 font-medium uppercase tracking-[0.1em]">
            <span className="dot rounded-full bg-term-amber" />
            Pre-license
            <span className="hidden normal-case tracking-normal text-ink-subtle sm:inline">
              · no capital deployed
            </span>
          </span>
          <Link
            href="/how-it-works"
            className="flex min-w-0 items-center gap-2 transition-colors hover:text-ink"
          >
            <span className="truncate">
              Paper-trading mirror is live. See how verification works
            </span>
            <span aria-hidden>→</span>
          </Link>
        </div>
      </div>

      <div className="container-hero flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-10">
          <Link href="/" className="shrink-0">
            <span className="brand-text text-xl text-ink">Sisul</span>
          </Link>

          <nav className="hidden items-center gap-7 md:flex">
            <NavDropdown label="Platform" items={PLATFORM} />
            <NavDropdown label="Company" items={COMPANY} />
            {isSignedIn && <NavLink href="/dashboard">Dashboard</NavLink>}
            {isAdmin && <NavLink href="/admin/traders">Admin</NavLink>}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle className="border-line" />
          {isSignedIn ? (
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
              <Button asChild size="sm" variant="primary">
                <Link href="/marketplace">Browse traders</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="py-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink"
    >
      {children}
    </Link>
  );
}

/* Hover/focus dropdown panel: a white hairline card. Pure CSS visibility via
 * group-hover/group-focus-within keeps it stateless and keyboard-reachable. */
function NavDropdown({ label, items }: { label: string; items: MenuItem[] }) {
  return (
    <div className="group relative">
      <button
        type="button"
        aria-haspopup="true"
        className="flex items-center gap-1 py-2 text-sm font-medium text-ink-muted transition-colors hover:text-ink group-focus-within:text-ink"
      >
        {label}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="h-3.5 w-3.5 transition-transform duration-150 group-hover:rotate-180"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div className="invisible absolute left-0 top-full z-50 pt-2 opacity-0 transition-all duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">
        <div className="w-72 rounded-xl border border-line bg-canvas-card p-2 shadow-soft-lg">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="block rounded-lg px-3 py-2.5 transition-colors hover:bg-ink/[0.04]"
            >
              <span className="block text-sm font-medium text-ink">{item.title}</span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-ink-muted">
                {item.desc}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
