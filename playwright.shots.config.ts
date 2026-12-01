import { defineConfig } from '@playwright/test'
import base from './playwright.config.ts'

// Снимки экранов для глаз (npm run shots): кладутся в screenshots/, в репозиторий не идут.
export default defineConfig({ ...base, testIgnore: undefined, testDir: 'e2e/shots', timeout: 240_000 })
