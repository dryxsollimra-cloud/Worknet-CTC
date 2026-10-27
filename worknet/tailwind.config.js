/** Moved from js/tailwind-config.js - same theme, now compiled at build time instead of in the browser. */
module.exports = {
  darkMode: 'class',
  content: ['./public/index.html', './public/js/**/*.js'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'Georgia', 'serif'],
        sans: ['Figtree', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif']
      },
      colors: {
        navy: { 950: '#07142b', 900: '#0b1f40', 800: '#122c57', 700: '#1b3d73', 600: '#27508f' }
      }
    }
  }
};
