'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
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
 * Client half of the site header (monopo register). A minimal floating ghost
 * nav: transparent with no fill, border, or shadow over the landing's dark hero
 * (white type at the very top of '/'), settling onto a quiet solid surface with
 * a single hairline once scrolled past the hero (and on every other page, where
 * it is solid throughout). Achromatic: no red, no boxes, no full-height CTA
 * block — just a single-line wordmark, ghost text links, and one restrained
 * pill action. The pre-license disclosure survives as a whisper-weight micro
 * label inline beside the wordmark. The server shell (site-header.tsx) supplies
 * session state.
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
  const [pastHero, setPastHero] = React.useState(false);
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const pathname = usePathname();

  React.useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 8);
      // Hold the ghost nav over most of the hero, then flip to solid.
      setPastHero(window.scrollY > window.innerHeight * 0.7);
    };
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

  // White type over the dark hero, only at the top of the landing.
  const onDark = pathname === '/' && !pastHero && !mobileOpen;

  const ctaHref = isSignedIn ? '/dashboard' : '/marketplace';
  const ctaLabel = isSignedIn ? 'Dashboard' : 'Browse traders';

  return (
    <header
      className={cn(
        'nav-fade-in sticky top-0 z-50 transition-[background-color,box-shadow,color] duration-300',
        // Ghost over the hero: no fill, no border, no shadow. Quiet solid
        // surface with a single hairline once past the hero / on other pages.
        onDark ? 'bg-transparent text-white' : 'bg-canvas text-ink',
        scrolled && !onDark && 'shadow-[0_1px_0_0_var(--line)]',
      )}
    >
      {/* One floating row. No bordered box, no slim status strip, no
          full-height inverted CTA block — it simply floats on whatever is
          beneath it (monopo register). */}
      <div className="container-hero flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-3 lg:gap-9">
          <Logo />
          {/* Pre-license disclosure, re-expressed as a whisper-weight inline
              micro label rather than a bordered status bar. Regulatory
              honesty kept; clutter dropped. */}
          <span
            className={cn(
              'hidden items-center gap-1.5 whitespace-nowrap text-[10.5px] font-medium uppercase tracking-[0.16em] transition-colors sm:flex',
              onDark ? 'text-white/55' : 'text-ink-subtle',
            )}
          >
            <span className="h-[5px] w-[5px] rounded-full bg-current" aria-hidden />
            Pre-license
            <span className="normal-case tracking-normal">· no capital deployed</span>
          </span>
          <nav className="hidden items-center gap-7 lg:flex">
            <NavDropdown label="Platform" items={PLATFORM} onDark={onDark} />
            <NavDropdown label="Company" items={COMPANY} onDark={onDark} />
            {isSignedIn && <NavLink href="/dashboard" onDark={onDark}>Dashboard</NavLink>}
            {isTrader && <NavLink href="/dashboard/paper" onDark={onDark}>Paper</NavLink>}
            {isAdmin && <NavLink href="/admin/traders" onDark={onDark}>Admin</NavLink>}
          </nav>
        </div>

        <div className="flex items-center gap-4 lg:gap-5">
          <ThemeToggle className={onDark ? 'border-white/30 text-white' : 'border-line'} />
          {isSignedIn ? (
            <>
              <Link
                href="/dashboard/security"
                className={cn(
                  'hidden text-[12.5px] font-medium uppercase tracking-[0.12em] transition-colors sm:inline-block',
                  onDark ? 'text-white/70 hover:text-white' : 'text-ink-muted hover:text-ink',
                )}
              >
                Account
              </Link>
              <SignOutButton variant="ghost" />
            </>
          ) : (
            <Link
              href="/sign-in"
              className={cn(
                'hidden text-[12.5px] font-medium uppercase tracking-[0.12em] transition-colors sm:inline-block',
                onDark ? 'text-white/70 hover:text-white' : 'text-ink-muted hover:text-ink',
              )}
            >
              Log in
            </Link>
          )}
          {/* The single restrained ghost pill action (was a full-bleed inverted
              block). Hidden on phones, where the menu carries the action. */}
          <Link
            href={ctaHref}
            aria-label={ctaLabel}
            className={cn(
              'hidden h-8 items-center whitespace-nowrap rounded-full border px-4 text-[12.5px] font-medium uppercase tracking-[0.12em] transition-colors sm:inline-flex',
              onDark
                ? 'border-white/40 text-white hover:border-white hover:bg-white/10'
                : 'border-line-strong text-ink hover:border-ink',
            )}
          >
            {ctaLabel}
          </Link>
          {/* Mobile / tablet menu trigger (nav collapses below lg). */}
          <button
            type="button"
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="-mr-1.5 flex h-11 w-11 items-center justify-center lg:hidden"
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

      {/* Mobile / tablet menu panel (collapses below lg). `inert` when closed
          so its links leave the tab order and the a11y tree while hidden. */}
      <div
        inert={!mobileOpen ? true : undefined}
        className={cn(
          'overflow-hidden border-t border-line bg-canvas text-ink transition-[max-height,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:hidden',
          mobileOpen ? 'max-h-[80vh] opacity-100' : 'max-h-0 opacity-0',
        )}
      >
        <nav className="container-hero flex flex-col gap-6 py-7">
          {/* Pre-license disclosure, carried here too since the inline header
              label is hidden on phones. Regulatory honesty on every viewport. */}
          <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-ink-subtle">
            <span className="h-[5px] w-[5px] rounded-full bg-current" aria-hidden />
            Pre-license
            <span className="normal-case tracking-normal">· no capital deployed</span>
          </span>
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
              className="inline-flex h-11 w-full items-center justify-center rounded-full bg-ink text-sm font-semibold text-canvas"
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

/** Logomark + single-line tracked wordmark (monopo register). Inherits the
 *  header's current text color so it reads white over the dark hero. */
function Logo() {
  return (
    <Link href="/" aria-label="Sisul — home" className="flex shrink-0 items-center gap-2.5">
      <svg width="26" height="20" viewBox="0 0 34 26" fill="none" aria-hidden>
        <path
          d="M2 24L11 6l6 9 5-7 8 16"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      <span className="text-[15px] font-semibold leading-none tracking-[0.22em]">SISUL</span>
    </Link>
  );
}

function NavLink({
  href,
  children,
  onDark,
}: {
  href: string;
  children: React.ReactNode;
  onDark: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        'py-2 text-sm font-medium transition-colors',
        onDark ? 'text-white/75 hover:text-white' : 'text-ink-muted hover:text-ink',
      )}
    >
      <span className="nav-underline">{children}</span>
    </Link>
  );
}

/* Disclosure-navigation dropdown (APG pattern): state-driven so the visible
 * panel can never desync from aria-expanded. Opens on click (touch included),
 * on hover only for fine pointers, closes on Escape (refocusing the button),
 * on outside click, and when focus leaves the wrapper. */
function NavDropdown({
  label,
  items,
  onDark,
}: {
  label: string;
  items: MenuItem[];
  onDark: boolean;
}) {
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
          'flex items-center gap-1 py-2 text-sm font-medium transition-colors',
          onDark
            ? open
              ? 'text-white'
              : 'text-white/75 hover:text-white'
            : open
              ? 'text-ink'
              : 'text-ink-muted hover:text-ink',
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
