import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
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
