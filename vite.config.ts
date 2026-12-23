import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Адрес будущего сайта: https://rust-hack.github.io/mindloop/
// Другой путь (например, свой домен): VITE_BASE=/ npm run build
/** Русская типографика в готовой игре: тире не начинает строку, короткий предлог не остаётся в её конце. Меняем только пробелы в текстах экранов. */
const SHORT = 'а|без|в|во|для|до|за|и|из|или|к|ко|на|не|но|о|об|от|по|при|с|со|у|что|я'
const typography = {
  name: 'mindloop-typography',
  enforce: 'pre' as const,
  apply: 'build' as const,
  transform(code: string, id: string) {
    if (!/\/src\/.*\.tsx?$/.test(id) || /\/src\/data\//.test(id)) return null
    const out = code
      .replace(/(?<=\S) — /g, '\u00a0— ')
      .replace(new RegExp(`(?<=^|[\\s«(>'\`"\u00a0])(${SHORT}) (?=[«а-яё\\d])`, 'gimu'), '$1\u00a0')
    return { code: out, map: null }
  },
}

export default defineConfig({
  base: process.env.VITE_BASE ?? '/mindloop/',
  plugins: [typography, react()],
  // Старые телефоны (iPhone с iOS 14–15, старый Android): без этого у них вместо игры остаётся заставка.
  build: { target: ['es2020', 'safari14', 'chrome87'] },
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
  },
})
