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
  { href: '/contact', title: 'Contact', desc: 'Questions, privacy, accessibility' },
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
  isTrader,
}: {
  isSignedIn: boolean;
  isAdmin: boolean;
  isTrader: boolean;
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
        'nav-fade-in sticky top-0 z-50 transition-colors duration-200',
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
            {isTrader && <NavLink href="/dashboard/paper">Paper</NavLink>}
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
      <span className="nav-underline">{children}</span>
    </Link>
  );
}

/* Disclosure-navigation dropdown (APG pattern): state-driven so the visible
 * panel can never desync from aria-expanded. Opens on click (touch included),
 * on hover only for fine pointers, closes on Escape (refocusing the button),
 * on outside click, and when focus leaves the wrapper. */
function NavDropdown({ label, items }: { label: string; items: MenuItem[] }) {
  const [open, setOpen] = React.useState(false);
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const panelId = React.useId();
  const hoverable = React.useRef(false);

  React.useEffect(() => {
    hoverable.current = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  }, []);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  return (
    <div
      ref={wrapperRef}
      className="relative"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse' && hoverable.current) setOpen(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && hoverable.current) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (!wrapperRef.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex items-center gap-1 py-2 text-sm font-medium transition-colors hover:text-ink',
          open ? 'text-ink' : 'text-ink-muted',
        )}
      >
        <span className="nav-underline">{label}</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={cn('h-3.5 w-3.5 transition-transform duration-150', open && 'rotate-180')}
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div
        id={panelId}
        className={cn(
          'absolute left-0 top-full z-50 origin-top-left pt-2 transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
          open
            ? 'visible translate-y-0 scale-100 opacity-100'
            : 'invisible translate-y-1 scale-[0.985] opacity-0',
        )}
      >
        <div className="w-72 rounded-xl border border-line bg-canvas-card p-2 shadow-soft-lg">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              tabIndex={open ? undefined : -1}
              onClick={() => setOpen(false)}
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
