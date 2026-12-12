import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { siteEntry } from './scripts/site-entry.ts'

export default defineConfig({
  plugins: [siteEntry(), vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    emptyOutDir: true,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              test: /node_modules[\\/]three[\\/]/,
              name: 'three-vendor',
              maxSize: 450_000,
            },
          ],
        },
      },
    },
  },
  server: {
    proxy: {
      '/api/mqtt': {
        target: 'http://127.0.0.1:1880',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/mqtt/, ''),
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,vue}'],
    maxWorkers: 2,
  },
})
