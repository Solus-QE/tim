import { ImageResponse } from 'next/og';

export const runtime = 'nodejs';
export const alt = 'Sisul: US algorithmic trader capital marketplace';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** Default OG image used by the homepage and any page without a more
 *  specific opengraph-image.tsx. */
export default function OG() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          padding: '72px',
          background: '#151414',
          color: '#fafafa',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 28,
              background: '#ff5e1f',
              color: '#fafafa',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 36,
              fontWeight: 700,
            }}
          >
            S
          </div>
          <div style={{ fontSize: 40, fontWeight: 600, color: '#f0e3de' }}>Sisul</div>
        </div>
        <div
          style={{
            marginTop: 72,
            fontSize: 64,
            fontWeight: 700,
            letterSpacing: '-0.02em',
            lineHeight: 1.05,
            maxWidth: 900,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div>A US marketplace connecting</div>
          <div style={{ color: '#ff5e1f' }}>profitable algorithmic traders</div>
          <div>with accredited investors.</div>
        </div>
        <div
          style={{
            marginTop: 'auto',
            paddingTop: 32,
            borderTop: '1px solid rgba(240, 227, 222, 0.18)',
            display: 'flex',
            gap: 32,
            fontSize: 20,
            color: '#b3aca8',
          }}
        >
          <span>Cryptographically verified track records</span>
          <span>·</span>
          <span>Separately managed accounts</span>
          <span>·</span>
          <span>Performance fees only</span>
        </div>
      </div>
    ),
    size,
  );
}
