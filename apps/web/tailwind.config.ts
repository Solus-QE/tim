import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx,mdx}'],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: '1rem', md: '2rem' },
      screens: { '2xl': '1280px' },
    },
    extend: {
      colors: {
        // Serious-finance palette. Deep blue primary, off-white surface.
        ink: {
          DEFAULT: '#0B1220',
          muted: '#3A4255',
          subtle: '#6B7280',
        },
        canvas: {
          DEFAULT: '#FAFAF9',
          alt: '#F2F1EE',
        },
        accent: {
          DEFAULT: '#0E3B6B', // tim deep blue
          fg: '#FFFFFF',
        },
        success: '#0F7B5F',
        danger: '#B12A2A',
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      fontVariantNumeric: {
        tabular: 'tabular-nums',
      },
    },
  },
  plugins: [],
};

export default config;
