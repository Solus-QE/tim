import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  // While the pre-launch gate is on (SITE_PASSWORD set), keep the whole site out
  // of search indexes — it isn't meant to be publicly discoverable yet.
  if (process.env.SITE_PASSWORD) {
    return { rules: [{ userAgent: '*', disallow: '/' }] };
  }
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        // Auth + intent surfaces shouldn't be crawled.
        disallow: ['/dashboard', '/sign-in', '/sign-out', '/api/', '/verify/'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
