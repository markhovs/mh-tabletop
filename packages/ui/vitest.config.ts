import tailwindcss from '@tailwindcss/vite';
import { defineProject } from 'vitest/config';
import type { BrowserCommand } from 'vitest/node';

import { browserDeps, browsers, patience } from '../../vitest.browser.ts';

const reducedMotion: BrowserCommand<[on: boolean]> = async (context, on) => {
  if (context.provider.name !== 'playwright')
    throw new Error('Needs the Playwright provider.');
  await context.page.emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' });
};

export default defineProject({
  plugins: [tailwindcss()],
  optimizeDeps: { include: browserDeps },
  test: {
    name: 'ui',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    expect: patience,
    browser: { ...browsers(), commands: { reducedMotion } },
  },
});
