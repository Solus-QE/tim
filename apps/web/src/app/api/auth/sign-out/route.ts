import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';

// Sign-out is rate-limited so a malicious page that the user is logged into
// can't spam Set-Cookie churn from the same browser. The legitimate user
// never hits this limit; it just bounds abuse.
const RL = { limit: 30, windowMs: 60_000 } as const;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();
  const rl = rateLimit({
    bucket: 'auth:sign-out',
    identifier: clientIdFromRequest(req),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);
  await clearSessionCookie();
  // `no-store` so the cookie-clearing response is never cached. Same
  // reasoning as the sign-in route: the Set-Cookie here is load-bearing.
  return NextResponse.json(
    { ok: true, redirect: '/' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
