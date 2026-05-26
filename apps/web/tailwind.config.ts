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
        // Dark-mode finance palette. Near-black canvas, electric-blue accent,
        // refined neutrals tuned for long-form reading on dark backgrounds.
        ink: {
          DEFAULT: '#F5F7FA',   // primary text on dark
          muted: '#A1A8B8',     // secondary text
          subtle: '#6B7484',    // tertiary text
        },
        canvas: {
          DEFAULT: '#08090C',   // page background
          alt: '#0E1014',       // raised surface
          card: '#11141B',      // card surface
        },
        line: {
          DEFAULT: 'rgba(255, 255, 255, 0.08)',
          strong: 'rgba(255, 255, 255, 0.14)',
        },
        accent: {
          DEFAULT: '#5B9BFF',   // electric blue
          fg: '#08090C',
          glow: 'rgba(91, 155, 255, 0.35)',
          soft: 'rgba(91, 155, 255, 0.12)',
        },
        success: '#34D399',
        danger: '#F87171',
        warn: '#FBBF24',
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
        display: [
          'var(--font-sans)',
          'ui-sans-serif',
          'system-ui',
          'sans-serif',
        ],
      },
      fontVariantNumeric: {
        tabular: 'tabular-nums',
      },
      letterSpacing: {
        tightest: '-0.04em',
        tighter: '-0.025em',
      },
      boxShadow: {
        'glow-sm': '0 0 24px -8px rgba(91, 155, 255, 0.4)',
        'glow': '0 0 48px -12px rgba(91, 155, 255, 0.45)',
        'glow-lg': '0 0 80px -16px rgba(91, 155, 255, 0.5)',
      },
      backgroundImage: {
        'grid-fade':
          'radial-gradient(ellipse at top, rgba(91, 155, 255, 0.10), transparent 60%)',
      },
    },
  },
  plugins: [],
};

export default config;
