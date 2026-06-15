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
          // Inset panels sink BELOW the obsidian page (the inversion of the
          // old light-page dark-panel trick).
          deep: 'rgb(var(--canvas-deep) / <alpha-value>)',
          // The mid-gray stage the pinned pillars act plays out on.
          stage: 'rgb(var(--canvas-stage) / <alpha-value>)',
        },
        line: {
          DEFAULT: 'var(--line)',
          strong: 'var(--line-strong)',
          warm: 'var(--line-warm)',
        },
        // The one brand accent: vivid orange. `accent` aliases brand so legacy
        // call sites resolve with no edits. `accent-muted` is the AA-safe
        // orange for TEXT on light canvas; `accent-hover` the pill hover fill.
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
          hover: 'rgb(var(--accent-hover) / <alpha-value>)',
          muted: 'rgb(var(--accent-muted) / <alpha-value>)',
        },
        // Warm cream emphasis text for dark panels / footer (ink in light).
        cream: 'rgb(var(--cream) / <alpha-value>)',
        success: 'rgb(var(--success) / <alpha-value>)',
        danger: 'rgb(var(--danger) / <alpha-value>)',
        warn: 'rgb(var(--warn) / <alpha-value>)',
        // Live/online status cues — small dots and tags, never large fills.
        term: {
          green: 'rgb(var(--term-green) / <alpha-value>)',
          amber: 'rgb(var(--term-amber) / <alpha-value>)',
        },
        // Product-area category hues, used sparingly (audience split cards).
        cat: {
          blue: 'rgb(var(--cat-blue) / <alpha-value>)',
          green: 'rgb(var(--cat-green) / <alpha-value>)',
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
        // Editorial contrast serif (Fraunces), reserved for large display
        // numerals in the stats grid and pillars section. Never body/UI.
        serif: ['var(--font-serif)', 'Georgia', 'Cambria', 'Times New Roman', 'serif'],
        // Display headlines use the same single grotesk (Switzer via
        // --font-sans). One confident face across the whole site.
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
        // Ember light emission, the only sanctioned glow. Hairline ring +
        // soft halo; -strong for the rare hero-grade moment.
        glow: 'var(--glow-ember)',
        'glow-strong': 'var(--glow-ember-strong)',
      },
      // Tighter reference scale: hairline cards at xl (12px), inputs lg (8px),
      // large inset panels 2xl/3xl, pills via `full`.
      borderRadius: {
        none: '0',
        sm: '2px',
        DEFAULT: '4px',
        md: '6px',
        lg: '8px',
        xl: '12px',
        '2xl': '16px',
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
