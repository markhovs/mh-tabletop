import { defineConfig, devices } from '@playwright/test';

/**
 * Where the built app is served. CI uses the machine's network address: plain
 * http that isn't localhost, as on a phone at home, where browsers withhold
 * what they only give secure pages.
 */
const url = process.env.E2E_URL ?? 'http://localhost:4173';

export default defineConfig({
  testDir: '.',
  outputDir: 'test-results',
  // Each test seats several players in browsers of their own.
  workers: 2,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  forbidOnly: process.env.CI !== undefined,
  reporter: process.env.CI === undefined ? 'list' : [['github'], ['list']],
  use: { baseURL: url, trace: 'retain-on-failure' },
  webServer: {
    // The production build, with the headers and routing it is deployed with.
    command: 'npm run preview -w @mh-tabletop/web -- --port 4173 --strictPort --host',
    url: `${url}/health`,
    reuseExistingServer: process.env.CI === undefined,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /phone/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: /phone/ },
    // Timings, measured alone once the rest is done, so other tests don't slow
    // them. Only Chromium can slow itself down to a phone's pace.
    {
      name: 'phone',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /phone/,
      dependencies: ['chromium', 'webkit'],
    },
  ],
});
