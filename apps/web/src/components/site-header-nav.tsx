'use client';

import Link from 'next/link';
import * as React from 'react';
import { cn } from '@/lib/utils';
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
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Close the mobile menu on Escape.
  React.useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const ctaHref = isSignedIn ? '/dashboard' : '/marketplace';
  const ctaLabel = isSignedIn ? 'Dashboard' : 'Browse traders';

  return (
    <header
      className={cn(
        'nav-fade-in sticky top-0 z-50 bg-canvas transition-shadow duration-300',
        scrolled && 'shadow-[0_1px_0_0_var(--line)]',
      )}
    >
      {/* Slim strip: the persistent pre-license status plus one announcement. */}
      <div className="border-b border-line/50">
        <div className="container-hero flex h-9 items-center justify-between gap-3 text-[12px] text-ink-muted">
          <span className="flex shrink-0 items-center gap-1.5 font-medium uppercase tracking-[0.1em]">
            <span className="dot rounded-full bg-accent" />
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

      {/* Nav row: a bordered area that flexes, plus the signature full-height
          dark CTA block flush to the right edge (red on hover). */}
      <div className="flex h-16 items-stretch">
        <div className="flex flex-1 items-center justify-between gap-4 border-b border-line/50 pl-6 pr-5 md:pl-8">
          <div className="flex items-center gap-10">
            <Logo />
            <nav className="hidden items-center gap-7 lg:flex">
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
              <Link
                href="/sign-in"
                className="hidden text-sm font-medium text-ink-muted transition-colors hover:text-ink sm:inline-block"
              >
                Log in
              </Link>
            )}
            {/* Mobile / tablet menu trigger (nav collapses below lg). */}
            <button
              type="button"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((v) => !v)}
              className="-mr-1.5 flex h-11 w-11 items-center justify-center text-ink lg:hidden"
            >
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
                {mobileOpen ? (
                  <path d="M6 6l12 12M18 6L6 18" />
                ) : (
                  <>
                    <path d="M3 7h18" />
                    <path d="M3 12h18" />
                    <path d="M3 17h18" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>

        <Link
          href={ctaHref}
          className="hidden items-center whitespace-nowrap bg-ink px-8 text-sm font-medium tracking-tight text-canvas transition-colors duration-300 hover:bg-accent hover:text-brand-fg md:flex"
        >
          {ctaLabel}
        </Link>
      </div>

      {/* Mobile / tablet menu panel (collapses below lg). `inert` when closed
          so its links leave the tab order and the a11y tree while hidden. */}
      <div
        inert={!mobileOpen ? true : undefined}
        className={cn(
          'overflow-hidden border-t border-line bg-canvas transition-[max-height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:hidden',
          mobileOpen ? 'max-h-[80vh] opacity-100' : 'max-h-0 opacity-0',
        )}
      >
        <nav className="container-hero flex flex-col gap-6 py-7">
          <MobileGroup title="Platform" items={PLATFORM} onNav={() => setMobileOpen(false)} />
          <MobileGroup title="Company" items={COMPANY} onNav={() => setMobileOpen(false)} />
          {(isSignedIn || isTrader || isAdmin) && (
            <div className="flex flex-col gap-3 border-t border-line pt-5">
              {isSignedIn && (
                <MobileLink href="/dashboard" onNav={() => setMobileOpen(false)}>
                  Dashboard
                </MobileLink>
              )}
              {isTrader && (
                <MobileLink href="/dashboard/paper" onNav={() => setMobileOpen(false)}>
                  Paper desk
                </MobileLink>
              )}
              {isAdmin && (
                <MobileLink href="/admin/traders" onNav={() => setMobileOpen(false)}>
                  Admin
                </MobileLink>
              )}
            </div>
          )}
          <div className="flex flex-col gap-3 border-t border-line pt-5">
            {!isSignedIn && (
              <MobileLink href="/sign-in" onNav={() => setMobileOpen(false)}>
                Log in
              </MobileLink>
            )}
            <Link
              href={ctaHref}
              onClick={() => setMobileOpen(false)}
              className="inline-flex h-11 w-full items-center justify-center rounded-full bg-accent text-sm font-semibold text-brand-fg"
            >
              {ctaLabel}
            </Link>
          </div>
        </nav>
      </div>
    </header>
  );
}

function MobileGroup({
  title,
  items,
  onNav,
}: {
  title: string;
  items: MenuItem[];
  onNav: () => void;
}) {
  return (
    <div>
      <p className="label mb-3">{title}</p>
      <ul className="flex flex-col">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNav}
              className="block py-2 text-base font-medium text-ink"
            >
              {item.title}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MobileLink({
  href,
  children,
  onNav,
}: {
  href: string;
  children: React.ReactNode;
  onNav: () => void;
}) {
  return (
    <Link href={href} onClick={onNav} className="text-base font-medium text-ink">
      {children}
    </Link>
  );
}

/** Logomark + tracked wordmark, in the reference's two-line lockup. */
function Logo() {
  return (
    <Link href="/" aria-label="Sisul — home" className="flex shrink-0 items-center gap-2.5 text-ink">
      <svg width="30" height="23" viewBox="0 0 34 26" fill="none" aria-hidden>
        <path
          d="M2 24L11 6l6 9 5-7 8 16"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      <span className="flex flex-col leading-none">
        <span className="text-[15px] font-semibold tracking-[0.22em]">SISUL</span>
        <span className="mt-[3px] text-[8px] tracking-[0.38em] text-ink/70">
          VERIFIED TRADING
        </span>
      </span>
    </Link>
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
        <div className="glass w-72 rounded-xl border p-2 shadow-soft-lg">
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
