/**
 * Pure-function guards used by API routes.
 *
 * Each helper lives here so the route can stay focused on Prisma calls and
 * response shaping, and so each rule has one canonical place to test.
 *
 * The functions here are intentionally tiny: a single comparison, a regex,
 * a string sanitization. They get tested in `tests/route-guards.test.ts`.
 */

/**
 * Prisma cuids start with `c` followed by 24 alphanumerics. We accept a small
 * length range (20–30) to remain forward-compatible with cuid2 (~25 chars).
 *
 * Used by every admin route that takes an id from a URL param, so a path
 * shaped like `/admin/trader/<garbage>/approve` never reaches the database.
 */
export const CUID_RE = /^c[a-z0-9]{20,30}$/;

export function isLikelyCuid(value: string): boolean {
  return CUID_RE.test(value);
}

/**
 * Slug → safe filename component. Drops anything outside [a-z0-9-] and bounds
 * the length. The trader slug field is constrained at create time, but this
 * is defense-in-depth: if a malformed row slips into the DB (schema drift,
 * direct SQL), we still cannot produce a Content-Disposition with CR/LF or
 * other header-splitting characters.
 *
 * Empty input collapses to "trader" rather than producing a header with an
 * empty `filename=""` (some HTTP clients reject that).
 */
export function safeFilenameFromSlug(slug: string): string {
  const cleaned = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80);
  return cleaned || 'trader';
}

/**
 * True when the request should be allowed to use the direct (no-magic-link)
 * sign-in path. In production this is off by default; the operator can opt
 * back in with ALLOW_DIRECT_SIGNIN=1 for internal demos on the prod build.
 *
 * Pure function — takes the env values explicitly so the test can drive both
 * sides without mutating process.env.
 */
export function directSignInAllowed(env: {
  nodeEnv: string | undefined;
  allowDirectSignIn: string | undefined;
}): boolean {
  if (env.nodeEnv !== 'production') return true;
  return env.allowDirectSignIn === '1';
}
