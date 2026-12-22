import { defineProject, mergeConfig } from 'vitest/config';

import { browserDeps, browsers, patience, unhurried } from '../../vitest.browser.ts';
import { app } from './vite.app.ts';

export default mergeConfig(
  app,
  defineProject({
    optimizeDeps: { include: browserDeps },
    test: {
      name: 'web',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./src/test/setup.ts'],
      ...unhurried,
      expect: patience,
      browser: browsers(),
    },
  }),
);
