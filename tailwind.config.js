/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Brand tokens: forest green, warm cream, muted teal. Values live in src/index.css (light + dark).
        cream: 'var(--bg)',
        card: 'var(--card)',
        ink: 'var(--ink)',
        mute: 'var(--mut)',
        forest: 'var(--g)',
        btn: 'var(--btn)',
        teal: 'var(--t)',
        line: 'var(--bd)',
        warn: 'var(--warn)',
        ok: 'var(--ok)',
        bad: 'var(--bad)',
      },
      fontFamily: {
        serif: ['Georgia', 'Cambria', 'serif'],
        sans: ['system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
