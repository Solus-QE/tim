import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Pre-launch access gate. OPT-IN: it does nothing unless `SITE_PASSWORD` is set,
 * so a normal deploy is unaffected. When set, every page/route requires HTTP
 * Basic auth — a zero-config way to keep the pre-license site non-public (the
 * regulatory posture: not generally solicitable) without standing up Cloudflare
 * Access. Set `SITE_PASSWORD` (and optionally `SITE_USER`, default "sisul") on
 * the web service to turn it on; unset it on launch day.
 *
 * Exemptions (see `config.matcher`): Next internals and the health probe, so the
 * platform's health check still passes and the auth prompt's own assets load.
 */
export function middleware(req: NextRequest) {
  const password = process.env.SITE_PASSWORD;
  if (!password) return NextResponse.next();

  const expectedUser = process.env.SITE_USER || 'sisul';
  const header = req.headers.get('authorization') ?? '';
  if (header.startsWith('Basic ')) {
    try {
      const decoded = atob(header.slice('Basic '.length));
      const sep = decoded.indexOf(':');
      const user = decoded.slice(0, sep);
      const pass = decoded.slice(sep + 1);
      if (user === expectedUser && pass === password) {
        return NextResponse.next();
      }
    } catch {
      /* malformed header → fall through to challenge */
    }
  }

  return new NextResponse('Authentication required.', {
    status: 401,
    headers: {
      'WWW-Authenticate': 'Basic realm="Sisul (pre-launch)", charset="UTF-8"',
      'Cache-Control': 'no-store',
    },
  });
}

export const config = {
  // Gate everything except Next internals, the health probe, and the favicon.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/healthz).*)'],
};
