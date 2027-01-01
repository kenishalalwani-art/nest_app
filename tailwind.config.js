/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // NEST dark editorial palette. Values live in src/index.css.
        cream: 'rgb(var(--bg) / <alpha-value>)',
        surface: 'rgb(var(--surface) / <alpha-value>)',
        card: 'rgb(var(--card) / <alpha-value>)',
        elev: 'rgb(var(--elev) / <alpha-value>)',
        ink: 'rgb(var(--ink) / <alpha-value>)',
        mute: 'rgb(var(--mut) / <alpha-value>)',
        sage: 'rgb(var(--sage) / <alpha-value>)',
        forest: 'rgb(var(--sage) / <alpha-value>)',
        btn: 'rgb(var(--sage) / <alpha-value>)',
        teal: 'rgb(var(--sage) / <alpha-value>)',
        ivory: 'rgb(var(--ivory) / <alpha-value>)',
        line: 'rgb(var(--bd) / <alpha-value>)',
        warn: 'rgb(var(--warn) / <alpha-value>)',
        ok: 'rgb(var(--ok) / <alpha-value>)',
        bad: 'rgb(var(--bad) / <alpha-value>)',
      },
      fontFamily: {
        serif: ['Fraunces', 'Georgia', 'Cambria', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'],
      },
      keyframes: {
        rise: { from: { opacity: '0', transform: 'translateY(10px)' }, to: { opacity: '1', transform: 'none' } },
        fade: { from: { opacity: '0' }, to: { opacity: '1' } },
        pop: { from: { opacity: '0', transform: 'scale(.97) translateY(6px)' }, to: { opacity: '1', transform: 'none' } },
        slide: { from: { transform: 'translateX(-100%)' }, to: { transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        rise: 'rise .45s cubic-bezier(.2,.7,.2,1) both',
        fade: 'fade .3s ease both',
        pop: 'pop .22s ease both',
        slide: 'slide .25s cubic-bezier(.2,.7,.2,1) both',
      },
    },
  },
  plugins: [],
}
