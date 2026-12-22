import { defineConfig, devices } from '@playwright/test';

const PORT = 4400;
/** Set to test an already running application, for example one connected to a test copy of the backend. */
const target = process.env['E2E_BASE_URL'];
const ci = Boolean(process.env['CI']);

/** Runs against the production build, so the service worker and offline shell are tested too. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 2,
  retries: ci ? 1 : 0,
  forbidOnly: ci,
  reporter: ci ? [['html', { open: 'never' }], ['github']] : 'list',
  use: { baseURL: target ?? `http://localhost:${PORT}`, trace: 'retain-on-failure', locale: 'en-GB' },
  projects: ci
    ? [
        { name: 'chromium', use: devices['Desktop Chrome'] },
        { name: 'firefox', use: devices['Desktop Firefox'] },
        { name: 'phone', use: devices['Pixel 7'], testMatch: 'responsive.spec.ts' },
      ]
    : [
        // Uses the browser already installed, so nothing has to be downloaded.
        {
          name: 'edge',
          use: { ...devices['Desktop Edge'], channel: 'msedge' },
          testIgnore: 'responsive.spec.ts',
        },
        { name: 'phone', use: { ...devices['Pixel 7'], channel: 'msedge' }, testMatch: 'responsive.spec.ts' },
      ],
  webServer: target
    ? undefined
    : {
        command: `node tools/mock-api/server.mjs --port ${PORT} --static dist/web/browser`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: false,
      },
});
