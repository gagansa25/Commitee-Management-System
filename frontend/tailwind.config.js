/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: {
          50: '#fffdf8',
          100: '#fbf6ec',
          200: '#f5ebd9',
          300: '#ecdcbf',
        },
        maroon: {
          50: '#fbf1f0',
          100: '#f4dcda',
          200: '#e8b8b4',
          300: '#d48b85',
          400: '#bc5e57',
          500: '#a13f38',
          600: '#862d28',
          700: '#701a1a',
          800: '#541416',
          900: '#3c1012',
          950: '#25080a',
        },
        saffron: {
          50: '#fdf8eb',
          100: '#faedc7',
          200: '#f5d98b',
          300: '#eec052',
          400: '#e4a62c',
          500: '#d48a17',
          600: '#b96b10',
          700: '#944e10',
          800: '#793e14',
          900: '#653414',
        },
        ink: {
          50: '#f7f5f2',
          100: '#ebe6df',
          200: '#d8cfc2',
          300: '#b9ab99',
          400: '#9a8872',
          500: '#7f6d58',
          600: '#675744',
          700: '#514538',
          800: '#3d342b',
          900: '#2d2620',
          950: '#211a15',
        },
        forest: {
          50: '#f1f7f3',
          100: '#dcece1',
          200: '#bad9c5',
          300: '#8ebfa2',
          400: '#609f7d',
          500: '#438263',
          600: '#32684f',
          700: '#295440',
          800: '#234436',
          900: '#1e392e',
        },
      },
      fontFamily: {
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        odia: ['"Noto Sans Oriya"', '"DM Sans"', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 20px 60px -30px rgba(60, 16, 18, 0.28)',
        card: '0 8px 30px -18px rgba(60, 16, 18, 0.22)',
      },
      backgroundImage: {
        'jhoti':
          "radial-gradient(circle at 1px 1px, rgba(112,26,26,0.08) 1px, transparent 0)",
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        float: 'float 6s ease-in-out infinite',
        'fade-up': 'fadeUp 0.55s ease-out both',
      },
    },
  },
  plugins: [],
}
