import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  // The Prisma client used inside `@tim/db` must be transpiled by Next.
  transpilePackages: ['@tim/db'],
  typedRoutes: true,
};

export default config;
