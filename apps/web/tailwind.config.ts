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
        // Primary brand: Stripe indigo. `accent` aliases brand so legacy
        // call sites pick up the new color with no edits.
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
        // Editorial serif display (Newsreader), serif fallback stack.
        display: [
          'var(--font-display)',
          'ui-serif',
          'Georgia',
          'Cambria',
          'Times New Roman',
          'serif',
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
      // Sharp by intent. A hair of radius (2px) keeps inputs from looking
      // broken; `full` stays for dots and avatars only. No more pill/rounded-2xl.
      borderRadius: {
        none: '0',
        sm: '2px',
        DEFAULT: '2px',
        md: '2px',
        lg: '2px',
        xl: '3px',
        '2xl': '3px',
        '3xl': '4px',
        '4xl': '4px',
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
