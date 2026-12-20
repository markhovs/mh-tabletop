import tailwindcss from '@tailwindcss/vite';
import { defineProject } from 'vitest/config';

import { browserDeps, browsers, patience } from '../../vitest.browser.ts';

export default defineProject({
  plugins: [tailwindcss()],
  optimizeDeps: { include: browserDeps },
  test: {
    name: 'shootout-ui',
    include: ['src/ui/**/*.test.tsx'],
    setupFiles: ['./src/ui/test/setup.ts'],
    expect: patience,
    browser: browsers(),
  },
});
