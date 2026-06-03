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
        // Warm-neutral dark palette. The canvas has a touch of warmth (it's
        // not a pure cold #0a0b0e) so it reads as "considered" rather than
        // "default dark mode." The accent is a desaturated indigo used only
        // for genuine interaction.
        ink: {
          DEFAULT: '#E8E6E1',   // bone, slightly warm
          muted: '#8E8B85',
          subtle: '#5A5853',
        },
        canvas: {
          DEFAULT: '#0E0D0B',   // near-black with warm bias
          alt: '#15140F',
          card: '#1A1814',
        },
        line: {
          DEFAULT: 'rgba(232, 230, 225, 0.08)',
          strong: 'rgba(232, 230, 225, 0.14)',
        },
        accent: {
          DEFAULT: '#C9A878',   // muted brass — reads "publication," not "SaaS"
          fg: '#0E0D0B',
          soft: 'rgba(201, 168, 120, 0.10)',
        },
        // Restrained semantic colors — closer to FT/Bloomberg than to a
        // dashboard library.
        success: '#A8B89A',
        danger: '#C97B6B',
        warn: '#C9A878',
        // Terminal status cues — used ONLY for live/online + attention
        // indicators (a status dot, a "LIVE" tag), never as fills or large areas.
        term: {
          green: '#8FB573',
          amber: '#D2A24C',
        },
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
