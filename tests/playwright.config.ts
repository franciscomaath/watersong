import { defineConfig } from '@playwright/test';
import { env } from './support/env';

// Um worker só: todos os testes compartilham o mesmo banco do QA (5434) e a mesma biblioteca.
export default defineConfig({
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
  },
  projects: [
    {
      name: 'contract',
      testDir: './contract',
      use: { baseURL: env.apiUrl },
    },
    {
      name: 'e2e-desktop',
      testDir: './e2e',
      use: {
        baseURL: env.webUrl,
        browserName: 'chromium',
        viewport: { width: 1366, height: 768 },
        launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
      },
    },
    {
      name: 'e2e-mobile',
      testDir: './e2e',
      use: {
        baseURL: env.webUrl,
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
        launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] },
      },
    },
  ],
});
