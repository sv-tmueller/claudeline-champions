import { defineConfig, devices } from '@playwright/test';
import { originOf, readPort, serverPort } from './e2e/port';

// CLAUDELINE_PORT (default 5173) is read here and by the Vite config, which
// Playwright's webServer starts with this environment inherited.
const origin = originOf(readPort());
// The game server of the online specs, on a port that moves with the dev server's.
const gamePort = serverPort(readPort());

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  forbidOnly: !!process.env['CI'],
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: origin,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } }],
  webServer: [
    {
      command: 'npm run dev',
      url: origin,
      reuseExistingServer: !process.env['CI'],
    },
    {
      command: 'npm run server',
      port: gamePort,
      env: { PORT: String(gamePort) },
      reuseExistingServer: !process.env['CI'],
    },
    {
      command: 'node --experimental-strip-types --import ./tools/balance/register.ts e2e/short-match-server.ts',
      port: gamePort + 1,
      // It builds the page first.
      timeout: 180_000,
      reuseExistingServer: !process.env['CI'],
    },
  ],
});
