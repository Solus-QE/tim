/**
 * Admin-only CSV export of email subscriptions.
 *
 * Streamed as a text/csv attachment. Admin-gated; no rate limit because
 * the only callers are signed-in admins and the data set is small.
 */

import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';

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
  await requireAdmin();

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
    ? `tim-waitlist-${persona}-${stamp}.csv`
    : `tim-waitlist-${stamp}.csv`;

  return new Response(header + body + '\n', {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
