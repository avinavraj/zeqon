import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"SFNS Pro"',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Helvetica Neue"',
          'sans-serif',
        ],
        serif: ['"Bitter"', 'Georgia', 'serif'],
      },
      colors: {
        zeqon: {
          base: 'var(--bg-base)',
          surface: 'var(--bg-surface)',
          elevated: 'var(--bg-elevated)',
          ink: 'var(--text-primary)',
          muted: 'var(--text-secondary)',
          subtle: 'var(--text-muted)',
          accent: 'rgb(var(--accent-primary-rgb) / <alpha-value>)',
          'accent-ink': 'rgb(var(--accent-ink-rgb) / <alpha-value>)',
          warm: 'rgb(var(--accent-secondary-rgb) / <alpha-value>)',
          emerald: '#3ea87f',
          danger: '#d95757',
        },
      },
    },
  },
  plugins: [],
};

export default config;
