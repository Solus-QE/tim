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
        // Token VALUES live as CSS variables in globals.css so each name
        // resolves per theme (light / .dark). Channel triplets are consumed
        // as `rgb(var(--token) / <alpha-value>)` to keep /opacity modifiers
        // working; inherently translucent tokens (line) are stored whole.
        ink: {
          DEFAULT: 'rgb(var(--ink) / <alpha-value>)',
          muted: 'rgb(var(--ink-muted) / <alpha-value>)',
          subtle: 'rgb(var(--ink-subtle) / <alpha-value>)',
        },
        canvas: {
          DEFAULT: 'rgb(var(--canvas) / <alpha-value>)',
          alt: 'rgb(var(--canvas-alt) / <alpha-value>)',
          card: 'rgb(var(--canvas-card) / <alpha-value>)',
        },
        line: {
          DEFAULT: 'var(--line)',
          strong: 'var(--line-strong)',
        },
        // Single restrained accent (deep indigo on light, periwinkle on dark).
        // `accent` aliases brand so legacy call sites resolve with no edits.
        brand: {
          DEFAULT: 'rgb(var(--brand) / <alpha-value>)',
          fg: 'rgb(var(--brand-fg) / <alpha-value>)',
          soft: 'rgb(var(--brand) / 0.12)',
        },
        spring: {
          DEFAULT: 'rgb(var(--spring) / <alpha-value>)',
          fg: 'rgb(var(--spring-fg) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          fg: 'rgb(var(--accent-fg) / <alpha-value>)',
          soft: 'rgb(var(--accent) / 0.12)',
        },
        success: 'rgb(var(--success) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
        warn: 'rgb(var(--warn) / <alpha-value>)',
        // Live/online status cues — small dots and tags, never large fills.
        term: {
          green: 'rgb(var(--term-green) / <alpha-value>)',
          amber: 'rgb(var(--term-amber) / <alpha-value>)',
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
        // Display = the same clean sans (Inter) as body; headlines lean on
        // weight + tight tracking, not a separate face.
        display: [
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
      },
      backgroundImage: {
        // Gradients are retired. These keys are kept as FLAT fills so any
        // not-yet-reworked call site (bg-brand-gradient / bg-hero-wash) renders
        // a solid editorial color instead of a missing background.
        'brand-gradient':
          'linear-gradient(0deg, rgb(var(--brand)), rgb(var(--brand)))',
        'brand-gradient-soft':
          'linear-gradient(0deg, rgb(var(--canvas-alt)), rgb(var(--canvas-alt)))',
        'hero-wash': 'none',
      },
      boxShadow: {
        soft: 'var(--shadow-card)',
        'soft-lg': 'var(--shadow-card-lg)',
        brand: 'var(--shadow-brand)',
      },
      // Rounded scale (V7 register): soft cards, pill buttons via `full`.
      borderRadius: {
        none: '0',
        sm: '6px',
        DEFAULT: '8px',
        md: '10px',
        lg: '12px',
        xl: '16px',
        '2xl': '20px',
        '3xl': '24px',
        '4xl': '32px',
        full: '9999px',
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
