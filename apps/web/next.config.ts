import type { NextConfig } from 'next';

// Security headers applied to every response. We deliberately keep the CSP
// relatively strict; `unsafe-inline` on style-src is required for Next's
// runtime style injection, and `'unsafe-inline'`/`'unsafe-eval'` on script-src
// would be required only if we re-enabled runtime evaluation (we don't).
//
// Notes on the CSP nuances we cannot avoid yet:
//   - Next inlines small style blocks. `style-src 'self' 'unsafe-inline'` is
//     the recommended posture until we adopt nonces.
//   - Google Fonts (loaded via next/font) is served from our own origin at
//     build time, so we don't need to allow fonts.googleapis.com.
const SECURITY_HEADERS: { key: string; value: string }[] = [
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "object-src 'none'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self' 'unsafe-inline'",
      "connect-src 'self'",
      "manifest-src 'self'",
      "worker-src 'self' blob:",
      "upgrade-insecure-requests",
    ].join('; '),
  },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: [
      'accelerometer=()',
      'autoplay=()',
      'camera=()',
      'display-capture=()',
      'fullscreen=(self)',
      'geolocation=()',
      'gyroscope=()',
      'magnetometer=()',
      'microphone=()',
      'payment=()',
      'usb=()',
    ].join(', '),
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Resource-Policy', value: 'same-origin' },
];

const config: NextConfig = {
  reactStrictMode: true,
  // Hide the Next.js framework version in response headers.
  poweredByHeader: false,
  // The Prisma client used inside `@tim/db` must be transpiled by Next.
  transpilePackages: ['@tim/db'],
  typedRoutes: true,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: SECURITY_HEADERS,
      },
    ];
  },
};

export default config;
