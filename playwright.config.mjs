import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './tests/domain-d/e2e',
  timeout: 45000,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://127.0.0.1:4173', locale: 'es-ES', video: 'on', screenshot: 'only-on-failure', trace: 'retain-on-failure' },
  projects: [
    { name: 'mobile-web', use: { ...devices['Pixel 7'] } },
    { name: 'desktop-web', use: { viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: { command: 'node scripts/release/serve-preview.mjs', url: 'http://127.0.0.1:4173', reuseExistingServer: false },
});
