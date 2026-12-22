import { expect, test } from '@playwright/test'

// Мета-теги для ссылки в чате и файлы картинок на месте после сборки (проверяем собранную версию).
const SIZES: Record<string, [number, number]> = {
  'icon-512.png': [512, 512], 'icon-192.png': [192, 192], 'apple-touch-icon.png': [180, 180], 'favicon-32.png': [32, 32], 'icon-maskable-512.png': [512, 512],
  'og.png': [1200, 630], 'bot-640x360.png': [640, 360],
}

test('мета-теги, манифест и картинки на месте', async ({ page, request }) => {
  await page.goto('./')
  const meta = (sel: string) => page.locator(sel).getAttribute('content')
  expect(await page.title()).toContain('Mindloop')
  expect((await meta('meta[name=description]'))!.length).toBeGreaterThan(40)
  expect(await meta('meta[property="og:image"]')).toBe('https://rust-hack.github.io/mindloop/og.png?v=2')
  expect(await meta('meta[name="twitter:image"]')).toBe('https://rust-hack.github.io/mindloop/og.png?v=2')
  expect(await meta('meta[name="twitter:card"]')).toBe('summary_large_image')
  expect(await meta('meta[property="og:title"]')).toContain('Mindloop')
  expect(await meta('meta[name=theme-color]')).toBe('#ef6a50')
  for (const rel of ['icon', 'apple-touch-icon', 'manifest']) await expect(page.locator(`link[rel=${rel}]`).first()).toHaveAttribute('href', /\/mindloop\//)

  for (const [file, [w, h]] of Object.entries(SIZES)) {
    const r = await request.get(file)
    expect(r.status(), file).toBe(200)
    const b = await r.body()
    expect(b.readUInt32BE(16), `${file} ширина`).toBe(w)
    expect(b.readUInt32BE(20), `${file} высота`).toBe(h)
  }
  await expect(page.locator('link[rel=icon][type="image/svg+xml"]')).toHaveCount(0)
  expect(await page.locator('link[rel=icon]').first().getAttribute('href')).toContain('favicon-32.png')
  const m = await (await request.get('manifest.webmanifest')).json()
  expect(m).toMatchObject({ name: 'Mindloop', background_color: '#ef6a50', theme_color: '#ef6a50' })
  for (const icon of m.icons) expect((await request.get(icon.src)).status()).toBe(200)
})
