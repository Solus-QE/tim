import path from 'node:path';

import { PrismaPlugin } from '@prisma/nextjs-monorepo-workaround-plugin';
import type { NextConfig } from 'next';

// Security headers applied to every response. The CSP is the most load-bearing
// piece; tune it deliberately, not casually.
//
// Notes on the CSP we live with:
//   - `script-src 'self' 'unsafe-inline'` is required by Next 15 today — it
//     emits ~50 inline scripts per page (RSC streaming, route prefetch chunks)
//     without nonces. We mitigate the residual risk by (a) never using
//     `dangerouslySetInnerHTML` anywhere — every user string renders as a text
//     node — and (b) keeping `connect-src 'self'` so injected code couldn't
//     exfiltrate to a third-party origin. The proper hardening is a
//     nonce-emitting middleware; deferred until Phase 4 polish.
//   - `style-src 'self' 'unsafe-inline'` is similarly required by Next style
//     injection.
//   - We don't allow `'unsafe-eval'`. Anyone proposing a code path that needs
//     it should justify it; the answer is usually a different library.
//   - Google Fonts (loaded via next/font) is served from our own origin at
//     build time, so we don't need to allow fonts.googleapis.com.
const SECURITY_HEADERS: { key: string; value: string }[] = [
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      // Pair with frame-ancestors: also block this page from embedding any
      // iframes itself. Defense-in-depth against a future markdown/HTML path
      // that accidentally renders user content.
      "frame-src 'none'",
      // Block any plugin-driven embedding (Flash, PDF viewers etc.).
      "child-src 'none'",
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
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: [
      'accelerometer=()',
      'ambient-light-sensor=()',
      'autoplay=()',
      'battery=()',
      'camera=()',
      'display-capture=()',
      'document-domain=()',
      'encrypted-media=()',
      'execution-while-not-rendered=()',
      'execution-while-out-of-viewport=()',
      'fullscreen=(self)',
      'geolocation=()',
      'gyroscope=()',
      'hid=()',
      'idle-detection=()',
      'magnetometer=()',
      'microphone=()',
      'midi=()',
      'payment=()',
      'picture-in-picture=()',
      'publickey-credentials-get=()',
      'screen-wake-lock=()',
      'serial=()',
      'sync-xhr=()',
      'usb=()',
      'web-share=()',
      'xr-spatial-tracking=()',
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
  // Keep the dev-tools indicator out of dev screenshots; the marketing shots
  // in public/shots/ are captured from the dev server (docs/design.md).
  devIndicators: false,
  // Self-contained build for Docker/containerized hosting: emits
  // `.next/standalone` with only the traced runtime deps, so the production
  // image doesn't need the full node_modules or a pnpm install. The trace root
  // is the monorepo root so workspace deps (@tim/db) are followed correctly.
  //
  // Skip standalone on Vercel: there the web app runs as serverless functions,
  // and Vercel's own build pipeline has special handling that bundles the
  // Prisma query engine into each function. `output: 'standalone'` bypasses
  // that handling and the engine goes missing at runtime ("Query Engine not
  // found"). Standalone is only needed for the Docker/Render image.
  output: process.env.VERCEL ? undefined : 'standalone',
  outputFileTracingRoot: path.join(__dirname, '../../'),
  // Hide the Next.js framework version in response headers.
  poweredByHeader: false,
  // The Prisma client used inside `@tim/db` must be transpiled by Next.
  transpilePackages: ['@tim/db'],
  typedRoutes: true,
  // Prisma's query engine is a native .node addon loaded via dynamic require,
  // which Vercel's serverless bundler does not trace in a pnpm monorepo: the
  // engine for the runtime target is generated but never copied next to the
  // function bundle, so runtime queries throw "Query Engine not found". This
  // official Prisma plugin copies the engine into each server bundle. Server
  // build only; it's a no-op in dev (which uses Turbopack, not webpack).
  webpack(config, { isServer }) {
    if (isServer) {
      config.plugins = [...config.plugins, new PrismaPlugin()];
    }
    return config;
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: SECURITY_HEADERS,
      },
      {
        // API responses are never indexable. We intentionally do NOT pin a
        // Cache-Control here: a few routes (the public verification export,
        // the healthz probe) set their own Cache-Control values and we
        // don't want to fight them. Per-route Cache-Control is set inline
        // on the auth + sign-in routes that carry Set-Cookie.
        source: '/api/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default config;
