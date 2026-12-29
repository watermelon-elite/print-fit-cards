import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'e2e',
  timeout: 65000,
  workers: 1,
  reporter: 'list',
  expect: { timeout: 6500 },
  use: {
    actionTimeout: 7000,
    baseURL: 'http://127.0.0.1:4317/fit/',
    channel: process.env.PLAYWRIGHT_CHANNEL || (process.env.CI ? 'chromium' : 'chrome'),
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
  webServer: {
    command: 'pnpm preview --base=/fit/ --outDir=.test-site --host 127.0.0.1 --port 4317 --strictPort',
    url: 'http://127.0.0.1:4317/fit/',
  },
})
