/**
 * Admin-only CSV export of email subscriptions.
 *
 * Streamed as a text/csv attachment. Admin-gated and read-only, but we still
 * apply the same-origin and rate-limit guards the rest of the surface uses:
 * defense-in-depth against a cross-origin pull of the waitlist (e.g. an admin
 * tricked into loading an attacker page that forces this download) and a cap
 * on how fast the export can be hammered.
 */

import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';

const RL = { limit: 20, windowMs: 60_000 } as const;

// Characters Excel/Google Sheets interpret as the start of a formula. A user
// who registers with `source=@SUM(...)` could otherwise exfiltrate the
// downloading admin's data the moment they open the CSV.
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function escapeCsvField(value: string | null | undefined): string {
  if (value == null) return '';

  let v = value;
  // Defang formula-like cells by prefixing with a single quote, which spreadsheet
  // apps treat as a literal-text marker that is not part of the rendered value.
  // The prefix is invisible in Excel/Sheets but visible in plain-text tooling —
  // an acceptable trade-off for "this cell can never be a formula."
  if (FORMULA_PREFIX.test(v)) {
    v = `'${v}`;
  }

  // RFC 4180: quote fields containing commas, quotes, or newlines; double-quote any embedded quotes.
  if (/[",\r\n]/.test(v)) {
    return `"${v.replace(/"/g, '""')}"`;
  }
  return v;
}

export async function GET(req: Request) {
  // GET is a "safe method" so isSameOrigin returns true for it, but we keep the
  // call in the same position the rest of the surface uses so the guard order
  // stays uniform and a future method change can't quietly skip it.
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireAdmin();

  const rl = rateLimit({
    bucket: 'admin:subscriptions:export',
    identifier: clientIdFromRequest(req, user.id),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  const url = new URL(req.url);
  const personaParam = url.searchParams.get('persona');
  const persona =
    personaParam === 'trader' || personaParam === 'investor' || personaParam === 'both'
      ? personaParam
      : undefined;

  const rows = await prisma.emailSubscription.findMany({
    where: persona ? { persona } : undefined,
    orderBy: { createdAt: 'desc' },
  });

  const header = 'email,persona,source,created_at\n';
  const body = rows
    .map(
      (r) =>
        `${escapeCsvField(r.email)},${escapeCsvField(r.persona)},${escapeCsvField(
          r.source,
        )},${r.createdAt.toISOString()}`,
    )
    .join('\n');

  const stamp = new Date().toISOString().slice(0, 10);
  const filename = persona
    ? `sisul-waitlist-${persona}-${stamp}.csv`
    : `sisul-waitlist-${stamp}.csv`;

  return new Response(header + body + '\n', {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
