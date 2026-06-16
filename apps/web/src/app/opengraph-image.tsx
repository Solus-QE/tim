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
          background: '#000000',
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
              background: '#ffffff',
              color: '#000000',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 36,
              fontWeight: 700,
            }}
          >
            S
          </div>
          <div style={{ fontSize: 40, fontWeight: 600, color: '#fafafa' }}>Sisul</div>
        </div>
        <div
          style={{
            marginTop: 72,
            fontSize: 64,
            fontWeight: 600,
            letterSpacing: '-0.03em',
            lineHeight: 1.05,
            maxWidth: 900,
            color: '#a3a3a3',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
          }}
        >
          <div>A US marketplace connecting</div>
          <div style={{ color: '#fafafa' }}>profitable algorithmic traders</div>
          <div>with accredited investors.</div>
        </div>
        <div
          style={{
            marginTop: 'auto',
            paddingTop: 32,
            borderTop: '1px solid rgba(255, 255, 255, 0.18)',
            display: 'flex',
            gap: 32,
            fontSize: 20,
            color: '#a3a3a3',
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
