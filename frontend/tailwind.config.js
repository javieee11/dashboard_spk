/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#0A0C09',
        moss: '#1B1F1A',
        olive: '#2D3F0E',
        limebrand: '#8CB31D',
        spk: {
          canvas: 'var(--bg-canvas)',
          surface: 'var(--bg-surface)',
          inset: 'var(--bg-inset)',
          elevated: 'var(--bg-elevated)',
          hover: 'var(--bg-hover)',
          stickyhover: 'var(--bg-sticky-hover)',
          footer: 'var(--bg-footer)',
          text: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
          accent: 'var(--text-accent)',
          lime: '#8CB31D',
          onlime: '#0A0C09',
          olive: '#2D3F0E',
          border: 'var(--border-subtle)',
          borderaccent: 'var(--border-accent)',
          thead: 'var(--table-head-bg)',
          theadtext: 'var(--table-head-text)',
          theadsub: 'var(--table-head-sub)',
          theadborder: 'var(--table-head-border)',
          danger: 'var(--danger)',
          dangerbg: 'var(--danger-bg)',
          dangerborder: 'var(--danger-border)',
          dangertext: 'var(--danger-text)',
          amber: 'var(--amber)',
          amberbg: 'var(--amber-soft-bg)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      keyframes: {
        pageEnter: {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'page-enter': 'pageEnter 0.25s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      },
    },
  },
  plugins: [],
};
