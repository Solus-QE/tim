import type { Metadata } from 'next';
import { DM_Mono, Instrument_Sans, Schibsted_Grotesk } from 'next/font/google';
import './globals.css';

// Two-face setup mirroring the reference: Schibsted Grotesk carries display
// headlines (.display / font-display); Instrument Sans carries body and UI.
// DM Mono is reserved for numeric data. Deliberately not Inter.
const displayFace = Schibsted_Grotesk({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-display',
});

const sans = Instrument_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

// DM Mono is a static font: next/font requires the explicit weight list.
const mono = DM_Mono({
  subsets: ['latin'],
  display: 'swap',
  weight: ['300', '400', '500'],
  variable: '--font-mono',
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
// theme. Stored preference wins; otherwise the site is obsidian-first by
// default, regardless of the OS setting. The server already ships
// class="dark", so this only does work for stored light preferences.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');var d=t?t==='dark':true;var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      // Obsidian-first: the server ships class="dark" so no-JS visitors and
      // first paints are dark; the no-flash script removes it only when a
      // stored preference says light. `suppressHydrationWarning` covers that
      // swap. scroll-smooth serves same-page anchors (the landing's workflow
      // rail); Lenis overrides it while active, and the global reduced-motion
      // override forces scroll-behavior back to auto.
      className={`${displayFace.variable} ${sans.variable} ${mono.variable} scroll-smooth dark`}
    >
      <body className="min-h-screen flex flex-col font-sans">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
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
