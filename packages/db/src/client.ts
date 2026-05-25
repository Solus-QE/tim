import { PrismaClient } from '@prisma/client';

declare global {
  // eslint-disable-next-line no-var
  var __timPrisma: PrismaClient | undefined;
}

/**
 * Singleton Prisma client. In dev, Next.js hot-reload re-imports modules;
 * caching on globalThis prevents accumulating dozens of DB connections.
 */
export const prisma: PrismaClient =
  globalThis.__timPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.__timPrisma = prisma;
}
