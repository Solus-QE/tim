import { ImageResponse } from 'next/og';
import { prisma } from '@/lib/db';

export const runtime = 'nodejs';
export const alt = 'Verified algorithmic trader on Sisul';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/**
 * Dynamic Open Graph card for a trader profile.
 *
 * What it shows: trader display name, key metrics (return / Sharpe / max DD),
 * the verified badge, and the Sisul brand. Renders at request time and is
 * cached aggressively by Vercel's image CDN in prod; in dev it's recomputed
 * per request.
 */
export default async function OG({ params }: { params: { slug: string } }) {
  const trader = await prisma.traderProfile.findUnique({
    where: { publicSlug: params.slug },
    include: { performanceSnapshots: { orderBy: { asOf: 'desc' }, take: 1 } },
  });

  if (!trader) {
    return new ImageResponse(
      (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: '#FAFAF9',
            color: '#0B1220',
            fontSize: 64,
            fontWeight: 700,
          }}
        >
          Trader not found
        </div>
      ),
      size,
    );
  }

  const snap = trader.performanceSnapshots[0];
  const totalReturn = snap?.totalReturn ? Number(snap.totalReturn) : null;
  const sharpe = snap?.sharpe ? Number(snap.sharpe) : null;
  const maxDd = snap?.maxDrawdown ? Number(snap.maxDrawdown) : null;

  const fmtPct = (v: number | null) =>
    v === null ? '—' : `${v > 0 ? '+' : ''}${(v * 100).toFixed(2)}%`;
  const fmtPctUnsigned = (v: number | null) =>
    v === null ? '—' : `${(v * 100).toFixed(2)}%`;
  const fmtNum = (v: number | null) => (v === null ? '—' : v.toFixed(2));

  const returnColor =
    totalReturn === null ? '#3A4255' : totalReturn >= 0 ? '#0F7B5F' : '#B12A2A';

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          padding: '64px 72px',
          background: '#FAFAF9',
          color: '#0B1220',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        {/* Brand */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 6,
              background: '#0E3B6B',
              color: '#FAFAF9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 24,
              fontWeight: 700,
            }}
          >
            S
          </div>
          <div style={{ fontSize: 28, fontWeight: 600, color: '#0B1220' }}>Sisul</div>
          <div style={{ fontSize: 16, color: '#6B7280', marginLeft: 8 }}>
            verified algorithmic trader
          </div>
        </div>

        {/* Name */}
        <div
          style={{
            marginTop: 56,
            fontSize: 72,
            fontWeight: 700,
            letterSpacing: '-0.02em',
            lineHeight: 1.05,
            color: '#0B1220',
            display: 'flex',
          }}
        >
          {trader.displayName}
        </div>

        {/* Cryptographically verified badge */}
        <div
          style={{
            marginTop: 24,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            color: '#0F7B5F',
            fontSize: 22,
            fontWeight: 500,
          }}
        >
          <div
            style={{
              width: 24,
              height: 24,
              borderRadius: 999,
              background: '#0F7B5F',
              color: '#FAFAF9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: 16,
            }}
          >
            ✓
          </div>
          Cryptographically verified · {snap?.tradeCount ?? 0} trades
        </div>

        {/* Metrics row */}
        <div
          style={{
            display: 'flex',
            gap: 64,
            marginTop: 'auto',
            paddingTop: 40,
            borderTop: '1px solid rgba(11, 18, 32, 0.1)',
          }}
        >
          <Metric label="12-mo return" value={fmtPct(totalReturn)} color={returnColor} />
          <Metric label="Sharpe" value={fmtNum(sharpe)} color="#0B1220" />
          <Metric label="Max drawdown" value={fmtPctUnsigned(maxDd)} color="#B12A2A" />
        </div>
      </div>
    ),
    size,
  );
}

function Metric({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <div
        style={{
          fontSize: 14,
          textTransform: 'uppercase',
          letterSpacing: '0.08em',
          color: '#6B7280',
        }}
      >
        {label}
      </div>
      <div
        style={{
          marginTop: 6,
          fontSize: 48,
          fontWeight: 700,
          color,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </div>
    </div>
  );
}
