import { defineConfig } from '@playwright/test';

const production = process.env.SPLITLY_PRODUCTION === '1';
const port = production ? 3189 : 3000;
const baseURL = 'http://127.0.0.1:' + port;
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  use: {
    baseURL,
    channel: process.env.BROWSER_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : undefined),
  },
  webServer: {
    command: 'npm run ' + (production ? 'start' : 'dev') + ' -- --hostname 127.0.0.1 --port ' + port,
    url: baseURL,
    reuseExistingServer: !production,
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
    {
      name: 'phone',
      use: { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true },
    },
  ],
});
