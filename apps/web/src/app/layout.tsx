import type { Metadata } from 'next';
import { DM_Mono, Fraunces } from 'next/font/google';
import localFont from 'next/font/local';
import './globals.css';

// One confident grotesk carries the whole site, display and body alike:
// Switzer (Fontshare, self-hosted variable woff2). This collapses the former
// three-face system to two and is the editorial register the redesign targets.
// DM Mono stays, reserved strictly for live numeric data (.nums). The Tailwind
// `display` family also points at --font-sans, so headlines use Switzer too.
const switzer = localFont({
  src: './fonts/Switzer-Variable.woff2',
  display: 'swap',
  weight: '100 900',
  variable: '--font-sans',
});

// DM Mono is a static font: next/font requires the explicit weight list.
const mono = DM_Mono({
  subsets: ['latin'],
  display: 'swap',
  weight: ['300', '400', '500'],
  variable: '--font-mono',
});

// Editorial high-contrast serif, reserved for the large display numerals in the
// stats grid and the morphing pillars section (the Tresmares register pairs a
// neo-grotesk with a contrast serif for its numbers). Optical-size axis on, so
// it renders with full display contrast at the huge sizes it is used at. Never
// used for body or UI text.
const fraunces = Fraunces({
  subsets: ['latin'],
  display: 'swap',
  // Variable font: leave weight unset (the wght axis stays variable) so the
  // optical-size axis can be requested. Used only for large display numerals.
  axes: ['opsz'],
  variable: '--font-serif',
});

export const metadata: Metadata = {
  title: {
    default: 'Sisul: algorithmic trader capital marketplace',
    template: '%s · Sisul',
  },
  description:
    'Sisul connects profitable algorithmic traders with accredited US investors. Cryptographically verified track records. Performance fees only.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'),
  openGraph: {
    title: 'Sisul: algorithmic trader capital marketplace',
    description:
      'Cryptographically verified track records. Performance fees only. Built for accredited US investors.',
    type: 'website',
  },
  // Noindex while the pre-launch gate is on; index normally once it's lifted.
  robots: process.env.SITE_PASSWORD
    ? { index: false, follow: false }
    : { index: true, follow: true },
};

// Render every route dynamically (server-rendered per request) rather than
// prerendering at build. This app is fundamentally request-scoped — the header
// reads the session cookie, and most pages read live data — so static
// generation was both incorrect (stale) and a deploy hazard: it forced the
// BUILD to reach the database to prerender public pages. Dynamic rendering
// makes the production build database-free (so it can build anywhere), and
// Cloudflare in front caches the HTML at the edge for anonymous traffic, which
// is what carries scale. Applies to all nested routes.
export const dynamic = 'force-dynamic';

// Runs before first paint to set the theme class, avoiding a flash of the wrong
// theme. Stored preference wins; otherwise the site is light-first by default
// (the editorial redesign), regardless of the OS setting. The server ships no
// theme class, so this only does work for a stored dark preference.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');var d=t?t==='dark':false;var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      // Light-first: the server ships no theme class so no-JS visitors and
      // first paints are light; the no-flash script adds `dark` only when a
      // stored preference says so. `suppressHydrationWarning` covers that
      // swap. scroll-smooth serves same-page anchors (the landing's workflow
      // rail); Lenis overrides it while active, and the global reduced-motion
      // override forces scroll-behavior back to auto.
      className={`${switzer.variable} ${mono.variable} ${fraunces.variable} scroll-smooth`}
    >
      <body className="min-h-screen flex flex-col font-sans">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {/* Fail-safe for the framer-motion scroll reveals: with JavaScript
            disabled the entrance animations never run, so their initial hidden
            state would persist. This forces any reveal-marked element visible
            for no-JS visitors and crawlers. Ignored entirely when JS runs, so
            it cannot affect the live (animated) experience. */}
        <noscript>
          <style>{`.reveal-ssr{opacity:1!important}.reveal-ssr-mask{opacity:1!important;transform:none!important}`}</style>
        </noscript>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:border focus:border-line focus:bg-canvas-card focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
