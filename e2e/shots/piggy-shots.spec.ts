import { mkdirSync } from 'node:fs'
import { test } from '@playwright/test'
import { open } from '../helpers.ts'

const DIR = 'screenshots'
mkdirSync(DIR, { recursive: true })

// Снимки версии 0.5.1 «Копилка»: главный экран (390×844 и 360×740), хаб, Знакомство, выбор из 4, итог.
for (const [w, h] of [[390, 844], [360, 740]] as const) {
  for (const dark of [false, true]) {
    test(`снимки Копилки ${w}x${h}${dark ? ' тёмная' : ''}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? 'dark' : 'light' })
      const page = await ctx.newPage()
      const shot = async (n: string) => { await page.screenshot({ path: `${DIR}/${w}x${h}${dark ? '-dark' : ''}-v051-${n}.png` }) }
      await open(page, '2026-12-10', '&choice=1')
      await shot('today-empty')
      await page.getByTestId('piggy-open').click()
      await page.getByTestId('set-words').click()
      await page.getByTestId('set-countries').click()
      await shot('hub')
      await page.getByTestId('piggy-start').click()
      await page.getByTestId('piggy-card').waitFor()
      await shot('intro-word')
      await page.getByTestId('piggy-memo').click()
      await shot('intro-country')
      for (let k = 0; k < 9; k++) await page.getByTestId('piggy-memo').click()
      await page.getByTestId('piggy-done').waitFor()
      await shot('done')
      await page.getByRole('button', { name: 'Готово' }).click()
      await page.evaluate(() => window.mindloop!.setDate('2026-12-11'))
      await page.getByTestId('piggy-start').click()
      for (let k = 0; k < 10; k++) {
        if ((await page.getByTestId('piggy-card').getAttribute('data-kind')) === 'choice') break
        await page.getByTestId('piggy-show').click(); await page.getByTestId('piggy-know').click()
      }
      await page.getByTestId('piggy-options').waitFor()
      await shot('choice')
      await page.getByTestId('piggy-options').getByRole('button').nth(1).click()
      await shot('choice-answered')
      await page.getByRole('button', { name: 'Выйти' }).click()
      await page.getByTestId('exit-dialog').getByRole('button', { name: 'Выйти' }).click()
      await page.getByRole('button', { name: 'Назад' }).click()
      await shot('today')
      await ctx.close()
    })
  }
}
