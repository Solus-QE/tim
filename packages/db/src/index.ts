export * from './client';
// `Prisma` is re-exported as a value (not type-only) so server code can use
// runtime members like `Prisma.Decimal` for money-safe arithmetic. Type-only
// consumers (`import type { Prisma }`) are unaffected.
export { Prisma } from '@prisma/client';
export type {
  User,
  UserRole,
  MagicLinkConsumed,
  TraderProfile,
  TraderStatus,
  Trade,
  TradeSide,
  VerificationAnchor,
  PerformanceSnapshot,
  InvestorProfile,
  AccreditedStatus,
  AllocationIntent,
  AllocationIntentStatus,
  LetterOfIntent,
  EmailSubscription,
  WaitlistPersona,
} from '@prisma/client';
