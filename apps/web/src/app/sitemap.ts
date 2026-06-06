import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/db';

// The sitemap enumerates verified traders from the DB, so it must be generated
// at request time, not baked at build (the build container has no database).
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';

  const traders = await prisma.traderProfile.findMany({
    where: { status: 'verified' },
    select: { publicSlug: true, updatedAt: true },
  });

  const now = new Date();
  const staticPages: MetadataRoute.Sitemap = [
    { url: `${base}/`, lastModified: now, changeFrequency: 'weekly', priority: 1 },
    { url: `${base}/how-it-works`, lastModified: now, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${base}/marketplace`, lastModified: now, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/leaderboard`, lastModified: now, changeFrequency: 'daily', priority: 0.8 },
    { url: `${base}/legal/regulatory`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/legal/security`, lastModified: now, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${base}/about`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/press`, lastModified: now, changeFrequency: 'monthly', priority: 0.5 },
  ];

  const traderPages: MetadataRoute.Sitemap = traders.map((t) => ({
    url: `${base}/t/${t.publicSlug}`,
    lastModified: t.updatedAt,
    changeFrequency: 'daily',
    priority: 0.7,
  }));

  return [...staticPages, ...traderPages];
}
