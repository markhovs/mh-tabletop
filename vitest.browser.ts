import { playwright } from '@vitest/browser-playwright';
import type { BrowserCommand } from 'vitest/node';

/**
 * Bundled before a browser test run starts. Without this, Vite finds them
 * mid-run and reloads the page, which fails tests at random.
 */
export const browserDeps = [
  'react',
  'react-dom',
  'react-dom/client',
  'react/jsx-dev-runtime',
  'motion/react',
  'motion/react-m',
  'zod',
  'zod/mini',
  'vitest-browser-react',
  '@tanstack/react-router',
];

const reducedMotion: BrowserCommand<[on: boolean]> = async (context, on) => {
  if (context.provider.name !== 'playwright')
    throw new Error('Needs the Playwright provider.');
  await context.page.emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' });
};

/**
 * The browsers every browser test project runs in, headless through
 * Playwright: Chromium, and WebKit, the engine of every iPhone and iPad.
 */
export const browsers = () => ({
  enabled: true,
  provider: playwright(),
  headless: true,
  instances: [{ browser: 'chromium' as const }, { browser: 'webkit' as const }],
  // For tests to call; their types are in `browser-commands.d.ts`.
  commands: { reducedMotion },
});

/** How long a test waits for something to happen, in ms. CI draws slowly, so one second is not enough. */
export const patience = { poll: { timeout: 10_000 } };

/**
 * Browser tests start once the others are done, a few files at a time. Next to
 * whole simulated games, a browser gets too little of the machine and stalls.
 * A test has time for a few slow steps: each may take as long as `patience`.
 */
export const unhurried = {
  sequence: { groupOrder: 1 },
  maxWorkers: 4,
  testTimeout: 45_000,
};
