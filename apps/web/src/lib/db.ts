// Re-export the shared Prisma singleton so every server component goes
// through one connection pool. Importing from "@tim/db" inside server code
// works, but having a local alias keeps imports short.
export { prisma } from '@tim/db';
