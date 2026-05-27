import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx,mdx}'],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: '1.25rem', md: '2rem' },
      screens: { '2xl': '1280px' },
    },
    extend: {
      colors: {
        // Editorial dark palette tuned for long reading. The accent gets used
        // for true interaction (CTAs, links, focus rings) — not decoration.
        ink: {
          DEFAULT: '#EDEEF0',
          muted: '#9CA3AF',
          subtle: '#5C6371',
        },
        canvas: {
          DEFAULT: '#0A0B0E',
          alt: '#101216',
          card: '#13161C',
        },
        line: {
          DEFAULT: 'rgba(255, 255, 255, 0.08)',
          strong: 'rgba(255, 255, 255, 0.14)',
        },
        accent: {
          // Calmer, more "trading terminal" blue than electric saas blue.
          DEFAULT: '#7AA2F7',
          fg: '#0A0B0E',
          soft: 'rgba(122, 162, 247, 0.10)',
        },
        success: '#7CC295',
        danger: '#E07B7B',
        warn: '#D7B97F',
      },
      fontFamily: {
        sans: [
          'var(--font-sans)',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        mono: [
          'var(--font-mono)',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Consolas',
          'monospace',
        ],
        serif: [
          'var(--font-serif)',
          'ui-serif',
          'Georgia',
          'Cambria',
          'Times New Roman',
          'serif',
        ],
        // `display` is reserved for the editorial serif on hero headlines.
        display: [
          'var(--font-serif)',
          'ui-serif',
          'Georgia',
          'serif',
        ],
      },
      fontVariantNumeric: {
        tabular: 'tabular-nums',
      },
      letterSpacing: {
        tightest: '-0.045em',
        tighter: '-0.022em',
      },
    },
  },
  plugins: [],
};

export default config;
