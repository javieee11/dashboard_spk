/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#4A90E2',
          hover: '#2980B9',
          mint: '#50E3C2',
          gold: '#FFC107',
          amber: '#F39C12',
          canvas: '#F5F5F5',
          ink: '#333333',
          border: '#E8E8E8',
          ice: '#D9E3F0',
          navy: '#2C3E50',
        },
        danger: '#DC2626',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
