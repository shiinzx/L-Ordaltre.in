import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import os from 'os'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  cacheDir: path.join(os.tmpdir(), 'vite-cache-lordaltren'),
  resolve: {
    alias: {
      '@hero-bg': 'C:/Users/Administrator/.gemini/antigravity/brain/0c6eea50-6508-48ac-83c6-2ddd64b2538d/festival_hero_twilight_1797565246957.jpg',
    },
  },
  server: {
    port: 5173,
    fs: {
      allow: ['..', 'C:/Users/Administrator/.gemini/antigravity/brain/0c6eea50-6508-48ac-83c6-2ddd64b2538d'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      }
    }
  }
})
