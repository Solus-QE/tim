import type { Metadata } from 'next';
import { Inter, JetBrains_Mono, Newsreader } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-mono',
});

// Editorial serif for headlines and lead text — a financial-publication voice
// (think a broadsheet masthead), the opposite of a templated sans hero. Inter
// carries body/UI; mono is reserved for numeric data.
const display = Newsreader({
  subsets: ['latin'],
  display: 'swap',
  style: ['normal', 'italic'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-display',
});

export const metadata: Metadata = {
  title: {
    default: 'Sisul — Algorithmic trader capital marketplace',
    template: '%s · Sisul',
  },
  description:
    'Sisul connects profitable algorithmic traders with accredited US investors. Cryptographically verified track records. Performance fees only.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'),
  openGraph: {
    title: 'Sisul — Algorithmic trader capital marketplace',
    description:
      'Cryptographically verified track records. Performance fees only. Built for accredited US investors.',
    type: 'website',
  },
  robots: { index: true, follow: true },
};

// Runs before first paint to set the theme class, avoiding a flash of the
// wrong theme. Stored preference wins; otherwise follow the OS setting.
const themeScript = `(function(){try{var t=localStorage.getItem('theme');var d=t?t==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;var e=document.documentElement;e.classList.toggle('dark',d);e.style.colorScheme=d?'dark':'light';}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${jetbrains.variable} ${display.variable}`}
    >
      <body className="min-h-screen flex flex-col font-sans">
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
      </body>
    </html>
  );
}
