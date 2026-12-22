import { defineConfig } from '@playwright/test'

// Браузеры Playwright не скачиваем: берём установленный Google Chrome, без окна.
// Проверяем собранную версию (vite preview), а не dev-сервер.
// Порт можно сменить: PREVIEW_PORT=4181 npm run check (если 4173 занят чужим сервером соседнего проекта).
const port = process.env.PREVIEW_PORT ?? '4173'

export default defineConfig({
  testDir: 'e2e',
  testIgnore: '**/shots/**', // снимки — отдельной командой npm run shots
  timeout: 30_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}/mindloop/`,
    channel: 'chrome',
    headless: true,
    actionTimeout: 10_000, // зависшее нажатие падает сразу, а не ждёт конца теста
    viewport: { width: 390, height: 780 },
  },
  webServer: {
    command: `npx vite preview --port ${port} --strictPort`,
    url: `http://localhost:${port}/mindloop/`,
    reuseExistingServer: false,
    timeout: 30_000,
  },
})
