import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // 避免 lightningcss 对 Tailwind v4 at-rules 的告警/兼容性问题
    cssMinify: 'esbuild',
  },
})
