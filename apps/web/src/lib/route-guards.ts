/**
 * Pure-function guards used by API routes.
 *
 * Each helper lives here so the route can stay focused on Prisma calls and
 * response shaping, and so each rule has one canonical place to test.
 *
 * The functions here are intentionally tiny: a single comparison, a regex,
 * a string sanitization. They get tested in `tests/route-guards.test.mjs`
 * and `tests/admin-guards.test.mjs`.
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

/**
 * Admin user-deletion and decision guards.
 *
 * These live here, as pure functions, for the same reason the rest of this
 * file does: the admin routes that consume them require a session + a live
 * DB, so they can't be exercised end-to-end in a unit test. Extracting the
 * policy into pure predicates gives each rule one canonical definition that
 * both the route and `tests/admin-guards.test.mjs` import — so the test
 * exercises the real decision instead of a hand-copied duplicate that can
 * silently drift from the route.
 */

/**
 * True when the delete target is the operator themselves. Self-deletion is
 * refused so an admin can't lock themselves out mid-action; a *different*
 * admin can still remove them, which is the correct authorization model.
 */
export function isSelfTarget(targetId: string, sessionUserId: string): boolean {
  return targetId === sessionUserId;
}

/**
 * True when `targetEmail` is the configured break-glass ADMIN_EMAIL. Pass the
 * raw env value; we trim + lowercase it here. An unset/blank env disables the
 * guard (returns false) — there is no protected account to match against.
 */
export function isConfiguredAdminEmail(
  targetEmail: string,
  adminEmailEnv: string | undefined | null,
): boolean {
  const configured = (adminEmailEnv ?? '').trim().toLowerCase();
  if (configured.length === 0) return false;
  return targetEmail.toLowerCase() === configured;
}

/**
 * True when deleting this target would remove the last remaining admin.
 * Non-admin targets are never blocked by this rule. Keeps the system
 * recoverable regardless of which email the final admin holds.
 */
export function wouldRemoveLastAdmin(targetRole: string, adminCount: number): boolean {
  if (targetRole !== 'admin') return false;
  return adminCount <= 1;
}

/**
 * The only verbs the admin investor/trader decision routes accept. A type
 * predicate so callers narrow `decision` to the literal union after the check.
 */
export function isValidAdminDecision(value: string): value is 'approve' | 'reject' {
  return value === 'approve' || value === 'reject';
}
