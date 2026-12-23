/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif']
      },
      colors: {
        // Primary: calm teal-green
        brand: {
          50: '#effaf6',
          100: '#d8f3e9',
          200: '#b3e6d5',
          300: '#7fd2ba',
          400: '#48b79a',
          500: '#259b80',
          600: '#187d68',
          700: '#156455',
          800: '#145045',
          900: '#12423a'
        },
        // Accent: warm coral for calls to action
        accent: {
          50: '#fff4ed',
          100: '#ffe6d4',
          200: '#ffc9a8',
          400: '#ff8a4c',
          500: '#f96d2a',
          600: '#ea5416',
          700: '#c23f10'
        },
        ink: '#1c2526',
        cream: '#faf7f2'
      },
      boxShadow: {
        soft: '0 1px 2px rgba(16,24,40,.04), 0 4px 16px rgba(16,24,40,.06)',
        lift: '0 8px 30px rgba(16,24,40,.12)'
      }
    }
  },
  plugins: []
};
