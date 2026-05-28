import type { Metadata } from 'next';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Signing in…',
  robots: { index: false },
};

type SearchParams = Promise<{ token?: string }>;

/**
 * Magic-link landing page. We just forward the token to the redeem API,
 * which does the actual single-use consumption + session cookie + redirect.
 *
 * This page exists so the URL pattern `/sign-in/verify?token=...` is
 * shareable (clean and explanatory) while the heavy lifting stays in the
 * API route. There's no UI shown — `redirect()` returns 307 immediately.
 */
export default async function VerifyMagicLinkPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const token = params.token ?? '';
  if (!token) {
    redirect('/sign-in?error=link_invalid');
  }
  // Re-route through the API so cookies get set in the response headers.
  redirect(`/api/auth/magic-link/redeem?token=${encodeURIComponent(token)}`);
}
