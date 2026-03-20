import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Menlo', 'monospace'],
      },
      colors: {
        chronicle: {
          green: '#00ff88',
          red: '#ff4444',
          yellow: '#ffcc00',
          bg: '#0a0a0a',
          surface: '#111111',
          border: '#222222',
        },
      },
    },
  },
  plugins: [],
}

export default config
