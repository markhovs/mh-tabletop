import { defineProject, mergeConfig } from 'vitest/config';

import { browserDeps, browsers } from '../../vitest.browser.ts';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineProject({
    optimizeDeps: { include: browserDeps },
    test: {
      name: 'web',
      include: ['src/**/*.test.{ts,tsx}'],
      setupFiles: ['./src/test/setup.ts'],
      browser: browsers(),
    },
  }),
);
