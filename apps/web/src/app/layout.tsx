import type { Metadata } from 'next';
import { Hanken_Grotesk, JetBrains_Mono } from 'next/font/google';
import './globals.css';

// Hanken Grotesk carries body, UI, and headlines — a contemporary grotesk with
// a touch more character than the default sans, deliberately not Inter. Mono is
// reserved for numeric data.
const sans = Hanken_Grotesk({
  subsets: ['latin'],
  display: 'swap',
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  display: 'swap',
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
// theme. Stored preference wins; otherwise the site is dark-first by default
// (the V7 register), regardless of the OS setting.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');var d=t?t==='dark':true;var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      // Dark-first by default; the no-flash script flips to light only when a
      // stored preference says so. `suppressHydrationWarning` covers that swap.
      className={`dark ${sans.variable} ${jetbrains.variable}`}
    >
      <body className="min-h-screen flex flex-col font-sans">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
      </body>
    </html>
  );
}
