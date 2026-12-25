import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

/** Uses the Chrome that is already installed, so no browser is downloaded. Build first: npm run build && npm run build:demo */
const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8799;

export default defineConfig({
  testDir: `${root}tests/e2e`,
  outputDir: `${root}test-results`,
  timeout: 40_000,
  expect: { timeout: 12_000 },
  fullyParallel: true,
  reporter: 'list',
  use: { channel: 'chrome', viewport: { width: 1440, height: 860 }, trace: 'retain-on-failure' },
  projects: [
    { name: 'one-file', testMatch: ['journeys.spec.ts', 'quality.spec.ts'], use: { baseURL: `file://${root}dist/demo/index.html` } },
    { name: 'server', testMatch: 'server.spec.ts', fullyParallel: false, workers: 1, use: { baseURL: `http://localhost:${PORT}` } },
  ],
  webServer: {
    command: 'node --import tsx source-code/src/server/main.ts',
    cwd: root,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 15_000,
    env: { PORT: String(PORT), RAZORPAY_WEBHOOK_SECRET: 'test_webhook_secret', SESSION_SECRET: 'test_session_secret' },
  },
});
