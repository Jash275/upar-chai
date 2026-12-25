import { defineConfig, devices } from '@playwright/test';
import { CLIP } from './tests/e2e/setup';

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/setup.ts',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5199' },
  webServer: { command: 'npm run dev', url: 'http://localhost:5199', reuseExistingServer: true },
  projects: [
    { name: 'desktop', testIgnore: /head/, use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', testIgnore: /head/, use: { ...devices['Pixel 7'] } },
    { name: 'webkit', testIgnore: /head/, use: { ...devices['Desktop Safari'] } },
    {
      name: 'head',
      testMatch: /head/,
      timeout: 60000,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${CLIP}`] },
      },
    },
  ],
});
