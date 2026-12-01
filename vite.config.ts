import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Адрес будущего сайта: https://rust-hack.github.io/mindloop/
// Другой путь (например, свой домен): VITE_BASE=/ npm run build
export default defineConfig({
  base: process.env.VITE_BASE ?? '/mindloop/',
  plugins: [react()],
  // Phaser весит ~1,4 МБ и лежит в отдельном куске blink-*.js: он грузится только по «Играть».
  build: { chunkSizeWarningLimit: 1500 },
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
  },
})
