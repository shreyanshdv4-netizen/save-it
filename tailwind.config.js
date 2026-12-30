/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Segoe UI Variable"', '"Segoe UI"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"Cascadia Code"', '"JetBrains Mono"', 'Consolas', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        win: {
          accent: '#0078D4',
          accentHover: '#106EBE',
          accentLight: '#38BDF8',
          darkBg: '#14171C',
          darkPane: '#1B1F26',
          darkCard: '#222730',
          darkBorder: '#2D333F',
          lightBg: '#F3F5F8',
          lightPane: '#FAFBFD',
          lightCard: '#FFFFFF',
          lightBorder: '#E2E7F0',
        },
      },
    },
  },
  plugins: [],
};
