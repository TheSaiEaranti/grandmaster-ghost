/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        chess: {
          950: '#020c02',
          900: '#061206',
          800: '#0c1f0c',
          700: '#163016',
          600: '#1e4a1e',
          accent: '#22c55e',
          glow: '#4ade80',
          muted: '#86efac',
        },
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(40px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px) rotate(0deg)' },
          '50%': { transform: 'translateY(-22px) rotate(4deg)' },
        },
        'pulse-glow': {
          '0%, 100%': { opacity: '0.6' },
          '50%': { opacity: '1' },
        },
        'slide-in-left': {
          '0%': { opacity: '0', transform: 'translateX(-50px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'slide-in-right': {
          '0%': { opacity: '0', transform: 'translateX(50px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
      },
      animation: {
        'fade-up':          'fade-up 0.7s ease-out forwards',
        'fade-up-d1':       'fade-up 0.7s ease-out 0.15s forwards',
        'fade-up-d2':       'fade-up 0.7s ease-out 0.3s forwards',
        'fade-up-d3':       'fade-up 0.7s ease-out 0.45s forwards',
        'fade-up-d4':       'fade-up 0.7s ease-out 0.6s forwards',
        'fade-in-slow':     'fade-in 1.2s ease-out 0.8s forwards',
        'float':            'float 7s ease-in-out infinite',
        'float-slow':       'float 10s ease-in-out infinite',
        'float-med':        'float 8.5s ease-in-out infinite',
        'pulse-glow':       'pulse-glow 3s ease-in-out infinite',
        'slide-left':       'slide-in-left 0.7s ease-out forwards',
        'slide-right':      'slide-in-right 0.7s ease-out forwards',
      },
    },
  },
  plugins: [],
}
