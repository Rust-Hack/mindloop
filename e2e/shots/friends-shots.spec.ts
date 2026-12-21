import { mkdirSync } from 'node:fs'
import { test } from '@playwright/test'
import { open } from '../helpers.ts'

const DIR = 'screenshots'
mkdirSync(DIR, { recursive: true })

// Снимки версии 0.6 «Друзья»: согласие, список с данными, пустой список, главный экран с плиткой (390×844, светлая и тёмная).
for (const dark of [false, true]) {
  test(`снимки Друзей 390x844${dark ? ' тёмная' : ''}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: dark ? 'dark' : 'light' })
    const page = await ctx.newPage()
    const shot = async (n: string, full = false) => { await page.screenshot({ path: `${DIR}/390x844${dark ? '-dark' : ''}-v06-${n}.png`, fullPage: full }) }
    // пустой список
    await open(page, '2026-12-10', '&net=mock&tgname=Аня')
    await page.evaluate(() => window.mindloop!.loadDemo(true))
    await shot('home-tile')
    await shot('home-full', true)
    await page.getByTestId('friends-open').click()
    await shot('consent')
    await page.getByRole('button', { name: 'Включить' }).click()
    await page.getByTestId('friends-empty').waitFor()
    await shot('friends-empty')
    await ctx.close()
    // список с данными
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: dark ? 'dark' : 'light' })
    const p2 = await ctx2.newPage()
    await open(p2, '2026-12-10', '&net=mock&friends=4&chat=seed&tgname=Аня')
    await p2.evaluate(() => window.mindloop!.loadDemo(true))
    await p2.getByTestId('friends-open').click()
    await p2.getByRole('button', { name: 'Включить' }).click()
    await p2.getByTestId('friend-row').nth(4).waitFor()
    await p2.screenshot({ path: `${DIR}/390x844${dark ? '-dark' : ''}-v06-friends.png` })
    await p2.getByRole('button', { name: 'Назад' }).click()
    await p2.getByTestId('friends-line').filter({ hasText: 'из 5' }).waitFor()
    await p2.screenshot({ path: `${DIR}/390x844${dark ? '-dark' : ''}-v06-home-tile-data.png`, fullPage: true })
    await ctx2.close()
  })
}
