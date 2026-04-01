import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages 部署到子路径：/tobebetter-demo/
  base: '/tobebetter-demo/',
  plugins: [react(), tailwindcss()],
  build: {
    // 避免 lightningcss 对 Tailwind v4 at-rules 的告警/兼容性问题
    cssMinify: 'esbuild',
  },
})
