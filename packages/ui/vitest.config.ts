import tailwindcss from '@tailwindcss/vite';
import { playwright } from '@vitest/browser-playwright';
import { defineProject } from 'vitest/config';
import type { BrowserCommand } from 'vitest/node';

const reducedMotion: BrowserCommand<[on: boolean]> = async (context, on) => {
  if (context.provider.name !== 'playwright')
    throw new Error('Needs the Playwright provider.');
  await context.page.emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' });
};

export default defineProject({
  plugins: [tailwindcss()],
  // Bundle these up front, so a test run never reloads to discover them.
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-dev-runtime',
      'motion/react',
    ],
  },
  test: {
    name: 'ui',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test-setup.ts'],
    browser: {
      enabled: true,
      provider: playwright(),
      headless: true,
      instances: [{ browser: 'chromium' }],
      commands: { reducedMotion },
    },
  },
});
