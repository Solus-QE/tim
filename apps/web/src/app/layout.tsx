import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'tim — Algorithmic trader capital marketplace',
    template: '%s · tim',
  },
  description:
    'tim connects profitable algorithmic traders with accredited US investors. Cryptographically verified track records. Performance fees only.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'),
  openGraph: {
    title: 'tim — Algorithmic trader capital marketplace',
    description:
      'Cryptographically verified track records. Performance fees only. Built for accredited US investors.',
    type: 'website',
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen flex flex-col">{children}</body>
    </html>
  );
}
