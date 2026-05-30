import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireSession } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { clientIdFromRequest, rateLimit, rateLimitResponse } from '@/lib/rate-limit';
import { isSameOrigin, originRejectedResponse } from '@/lib/csrf';
import { isLikelyCuid } from '@/lib/route-guards';

const RequestBody = z.object({
  traderSlug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Invalid trader slug'),
});

const SignBody = z.object({
  // Bound the LOI id to the Prisma cuid shape before it reaches Prisma, matching
  // the sibling /api/intent/loi-request route and the canonical id-validation
  // rule in docs/security.md. Ownership is still verified after the lookup; this
  // refuses a malformed id up front (a forged-but-shaped value can't widen the
  // query, and a junk id gets a clean 400 instead of an unbounded findUnique).
  loiId: z.string().refine(isLikelyCuid, 'Invalid Letter of Intent id'),
  // Strip ASCII control characters so a malicious signer can't smuggle a
  // forged "[LOI-SIGNED ... by FAKE]" marker into the auditability breadcrumb
  // appended to allocation_intents.notes. Then collapse whitespace + bound length.
  signatureName: z
    .string()
    .transform((v) => v.replace(/[\x00-\x1F\x7F]/g, '').replace(/\s+/g, ' ').trim())
    .pipe(z.string().min(2, 'Type your legal name').max(200)),
});

const REQUEST_RL = { limit: 15, windowMs: 60_000 } as const;
// Signing is more sensitive — tighter window. Repeated POSTs to PATCH look
// like name-guessing or abuse on a leaked LOI id; the 403 in the body still
// catches mis-targeted ones, but rate-limiting blocks the volume.
const SIGN_RL = { limit: 10, windowMs: 60_000 } as const;

/**
 * POST /api/intent/loi
 * Investor requests a (sandbox) Letter of Intent for a trader they've
 * already expressed interest in. Idempotent — a second request returns the
 * existing LOI row instead of creating a duplicate.
 *
 * Pre-license, this is a self-attested sandbox flow. Production replaces
 * the `signed_at`/`pdf_url` columns with DocuSign envelope data and the
 * signature event with the webhook from DocuSign.
 */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'loi:request',
    identifier: clientIdFromRequest(req, user.id),
    ...REQUEST_RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }
  const parsed = RequestBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 },
    );
  }
  const { traderSlug } = parsed.data;

  const investor = await prisma.investorProfile.findUnique({ where: { userId: user.id } });
  if (!investor) {
    return NextResponse.json(
      {
        ok: false,
        error: 'You need an investor profile first.',
        redirect: '/dashboard/investor/onboarding',
      },
      { status: 409 },
    );
  }
  if (investor.accreditedStatus === 'unverified') {
    return NextResponse.json(
      {
        ok: false,
        error: 'Confirm your accredited status before requesting a Letter of Intent.',
        redirect: '/dashboard/investor/onboarding',
      },
      { status: 409 },
    );
  }

  const trader = await prisma.traderProfile.findUnique({ where: { publicSlug: traderSlug } });
  if (!trader) {
    return NextResponse.json({ ok: false, error: 'Trader not found.' }, { status: 404 });
  }

  const intent = await prisma.allocationIntent.findUnique({
    where: { investorId_traderId: { investorId: investor.id, traderId: trader.id } },
  });
  if (!intent) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Express interest with an amount first, then request the LOI from there.',
      },
      { status: 409 },
    );
  }
  if (intent.status === 'withdrawn' || intent.status === 'closed') {
    return NextResponse.json(
      { ok: false, error: 'This interest is closed. Re-express interest to start over.' },
      { status: 409 },
    );
  }

  try {
    const existingLoi = await prisma.letterOfIntent.findUnique({
      where: { allocationIntentId: intent.id },
    });
    if (existingLoi) {
      // If already signed, nothing to do. If pending, just hand back the same row.
      return NextResponse.json({ ok: true, loiId: existingLoi.id, alreadyExisted: true });
    }

    const loi = await prisma.letterOfIntent.create({
      data: {
        allocationIntentId: intent.id,
        // No DocuSign envelope yet — pre-license sandbox flow.
        docusignEnvelopeId: null,
      },
    });
    // Only move forward; never downgrade a signed intent.
    if (intent.status === 'interest') {
      await prisma.allocationIntent.update({
        where: { id: intent.id },
        data: { status: 'loi_requested' },
      });
    }
    return NextResponse.json({ ok: true, loiId: loi.id, alreadyExisted: false });
  } catch (err) {
    console.error('loi request failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not request the Letter of Intent.' },
      { status: 500 },
    );
  }
}

/**
 * PATCH /api/intent/loi
 * Sandbox sign action: investor types their legal name as a self-attested
 * signature. We stamp `signed_at` and bump the intent status. Production
 * replaces this with the DocuSign envelope-completed webhook.
 */
export async function PATCH(req: Request) {
  if (!isSameOrigin(req)) return originRejectedResponse();

  const { user } = await requireSession();

  const rl = rateLimit({
    bucket: 'loi:sign',
    identifier: clientIdFromRequest(req, user.id),
    ...SIGN_RL,
  });
  if (!rl.ok) return rateLimitResponse(rl);

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }
  const parsed = SignBody.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error.issues[0]?.message ?? 'Invalid input' },
      { status: 400 },
    );
  }
  const { loiId, signatureName } = parsed.data;

  const loi = await prisma.letterOfIntent.findUnique({
    where: { id: loiId },
    include: { allocationIntent: { include: { investor: true, trader: true } } },
  });
  if (!loi) {
    return NextResponse.json({ ok: false, error: 'Letter of Intent not found.' }, { status: 404 });
  }
  if (loi.allocationIntent.investor.userId !== user.id) {
    // Anti-CSRF on the route level: the LOI belongs to a different investor.
    return NextResponse.json({ ok: false, error: 'Not your LOI.' }, { status: 403 });
  }
  if (loi.signedAt) {
    return NextResponse.json({ ok: true, alreadySigned: true });
  }

  try {
    await prisma.$transaction([
      prisma.letterOfIntent.update({
        where: { id: loi.id },
        // Compose a stable "pdf_url" pointer at our own /loi/[id] view route.
        // Pre-DocuSign, the canonical view is the page; the signed-name + ts
        // is captured in our row.
        data: {
          signedAt: new Date(),
          pdfUrl: `/loi/${loi.id}`,
        },
      }),
      prisma.allocationIntent.update({
        where: { id: loi.allocationIntentId },
        data: {
          status: 'loi_signed',
          // Append the typed signature into notes for auditability. We do NOT
          // create a separate signature table pre-license; the LOI row + this
          // breadcrumb is sufficient until DocuSign carries the audit trail.
          notes: appendSignatureMarker(loi.allocationIntent.notes, signatureName),
        },
      }),
    ]);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('loi sign failed', err);
    return NextResponse.json(
      { ok: false, error: 'Could not record the signature.' },
      { status: 500 },
    );
  }
}

function appendSignatureMarker(prevNotes: string | null, signatureName: string): string {
  const stamp = `[LOI-SIGNED ${new Date().toISOString()} by ${signatureName.trim()}]`;
  if (!prevNotes) return stamp;
  return `${prevNotes}\n\n${stamp}`;
}
