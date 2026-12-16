import { playwright } from '@vitest/browser-playwright';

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

/** Headless Chromium through Playwright, for every browser test project. */
export const chromium = () => ({
  enabled: true,
  provider: playwright(),
  headless: true,
  instances: [{ browser: 'chromium' as const }],
});
