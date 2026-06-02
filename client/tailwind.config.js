/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['Syne', 'sans-serif'],
        body: ['DM Sans', 'sans-serif'],
      },
      colors: {
        navy: {
          950: '#060D1A',
          900: '#0C1A2E',
          800: '#122338',
          700: '#1A3050',
          600: '#234068',
          500: '#2D5280',
          400: '#3D6B9E',
          300: '#5A87B8',
        },
        electric: {
          600: '#0066FF',
          500: '#1A7AFF',
          400: '#4294FF',
          300: '#7AB4FF',
          200: '#B8D4FF',
          100: '#E0EDFF',
        },
        slate: {
          50: '#F8FAFC',
          100: '#F1F5F9',
          200: '#E2E8F0',
          300: '#CBD5E1',
          400: '#94A3B8',
          500: '#64748B',
          600: '#475569',
          700: '#334155',
          800: '#1E293B',
          900: '#0F172A',
        },
        emerald: {
          600: '#059669',
          500: '#10B981',
          400: '#34D399',
          100: '#D1FAE5',
          50: '#ECFDF5',
        },
        amber: {
          600: '#D97706',
          500: '#F59E0B',
          100: '#FEF3C7',
          50: '#FFFBEB',
        },
        rose: {
          600: '#E11D48',
          500: '#F43F5E',
          100: '#FFE4E6',
          50: '#FFF1F2',
        },
      },
      boxShadow: {
        'card': '0 1px 3px 0 rgba(12, 26, 46, 0.08), 0 1px 2px -1px rgba(12, 26, 46, 0.06)',
        'card-hover': '0 4px 12px 0 rgba(12, 26, 46, 0.12), 0 2px 6px -1px rgba(12, 26, 46, 0.08)',
        'elevated': '0 10px 40px -8px rgba(12, 26, 46, 0.18)',
        'electric': '0 0 0 3px rgba(0, 102, 255, 0.15)',
      },
      backgroundImage: {
        'navy-gradient': 'linear-gradient(135deg, #0C1A2E 0%, #1A3050 100%)',
        'electric-gradient': 'linear-gradient(135deg, #0066FF 0%, #4294FF 100%)',
        'surface-gradient': 'linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)',
      },
    },
  },
  plugins: [],
}
