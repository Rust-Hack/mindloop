import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Адрес будущего сайта: https://rust-hack.github.io/mindloop/
// Другой путь (например, свой домен): VITE_BASE=/ npm run build
export default defineConfig({
  base: process.env.VITE_BASE ?? '/mindloop/',
  plugins: [react()],
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
  },
})
