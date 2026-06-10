/**
 * Admin-only CSV export of contact messages.
 *
 * Streamed as a text/csv attachment. Admin-gated and read-only, but we still
 * apply the same-origin and rate-limit guards the rest of the surface uses:
 * defense-in-depth against a cross-origin pull of the inbox (e.g. an admin
 * tricked into loading an attacker page that forces this download) and a cap
 * on how fast the export can be hammered.
 *
 * The message column is unauthenticated free text, so escapeCsvField does
 * double duty here: formula defanging AND RFC 4180 quoting of the embedded
 * newlines that multi-line messages legitimately contain.
 */

import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { escapeCsvField } from '@/lib/csv';
import { isContactTopic } from '@/lib/contact';

const RL = { limit: 20, windowMs: 60_000 } as const;

export async function GET(req: Request) {
  // GET is a "safe method" so isSameOrigin returns true for it, but we keep the
  // call in the same position the rest of the surface uses so the guard order
  // stays uniform and a future method change can't quietly skip it.
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireAdmin();

  const rl = rateLimit({
    bucket: 'admin:messages:export',
    identifier: clientIdFromRequest(req, user.id),
    ...RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  const url = new URL(req.url);
  const topicParam = url.searchParams.get('topic');
  const topic = isContactTopic(topicParam) ? topicParam : undefined;

  const rows = await prisma.contactMessage.findMany({
    where: topic ? { topic } : undefined,
    orderBy: { createdAt: 'desc' },
  });

  const header = 'email,topic,persona,source,message,created_at\n';
  const body = rows
    .map(
      (r) =>
        `${escapeCsvField(r.email)},${escapeCsvField(r.topic)},${escapeCsvField(
          r.persona,
        )},${escapeCsvField(r.source)},${escapeCsvField(r.message)},${r.createdAt.toISOString()}`,
    )
    .join('\n');

  const stamp = new Date().toISOString().slice(0, 10);
  const filename = topic
    ? `sisul-messages-${topic}-${stamp}.csv`
    : `sisul-messages-${stamp}.csv`;

  return new Response(header + body + '\n', {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
