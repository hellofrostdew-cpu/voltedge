import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        obsidian: '#0B0F17',
        slateDark: '#111827',
        slatePanel: '#1E293B',
        electric: {
          DEFAULT: '#38BDF8',
          dark: '#0284C7',
        },
        neonViolet: '#C084FC',
      },
      backgroundImage: {
        'tech-gradient': 'linear-gradient(135deg, #38BDF8 0%, #C084FC 100%)',
        'glow-radial': 'radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.16), transparent 70%)',
      },
      boxShadow: {
        'electric-glow': '0 0 25px -5px rgba(56, 189, 248, 0.35)',
        'violet-glow': '0 0 25px -5px rgba(192, 132, 252, 0.35)',
      },
    },
  },
  plugins: [],
};

export default config;
