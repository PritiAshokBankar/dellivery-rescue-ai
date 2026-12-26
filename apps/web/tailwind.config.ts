import type { Config } from 'tailwindcss';
export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: { extend: {
    colors: { navy: { 950: '#0a1730', 900: '#0f2142', 800: '#17305c', 700: '#22427a' }, brand: { 50: '#eef5fe', 100: '#d9e8fc', 500: '#257de0', 600: '#1b64be', 700: '#1757ac' }, line: '#e1e7ef', ink: { DEFAULT: '#14233b', soft: '#53637c' }, canvas: '#f5f7fa' },
    fontFamily: { sans: ['"IBM Plex Sans Variable"', '"IBM Plex Sans Devanagari"', '"Noto Sans Tamil"', 'system-ui', 'sans-serif'] },
  } },
  plugins: [],
} satisfies Config;
