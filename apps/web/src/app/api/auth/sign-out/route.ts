import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/auth';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();
  await clearSessionCookie();
  return NextResponse.json({ ok: true, redirect: '/' });
}
