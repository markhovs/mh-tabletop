import tailwindcss from '@tailwindcss/vite';
import { defineProject } from 'vitest/config';

import { browserDeps, browsers, patience, unhurried } from '../../vitest.browser.ts';

export default defineProject({
  plugins: [tailwindcss()],
  optimizeDeps: { include: browserDeps },
  test: {
    name: 'ui',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
    ...unhurried,
    expect: patience,
    browser: browsers(),
  },
});
