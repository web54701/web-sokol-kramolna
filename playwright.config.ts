import { defineConfig } from '@playwright/test';
import { STACKS } from './tests/support/ports.mjs';

// Web počítá s českým časem; testy i prohlížeč musí používat stejný.
process.env.TZ = 'Europe/Prague';

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  // Každý proces má vlastní web i databázi (tests/support/server.mjs), takže se testy neovlivňují.
  fullyParallel: true,
  workers: STACKS,
  // Bez opakování: nestálý test se má opravit, ne schovat.
  retries: 0,
  forbidOnly: !!process.env.CI,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    browserName: 'chromium',
    locale: 'cs-CZ',
    timezoneId: 'Europe/Prague',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node tests/support/server.mjs',
    wait: { stdout: /PROSTREDI PRIPRAVENO/ },
    timeout: 180_000,
  },
});
