import tailwindcss from '@tailwindcss/vite';
import { defineProject } from 'vitest/config';

import { browserDeps, browsers, patience, unhurried } from '../../vitest.browser.ts';

export default defineProject({
  plugins: [tailwindcss()],
  optimizeDeps: {
    include: [...browserDeps, 'three', 'three/addons/controls/MapControls.js'],
  },
  test: {
    name: 'skyfolk-ui',
    include: ['src/ui/**/*.test.tsx'],
    setupFiles: ['./src/ui/test/setup.ts'],
    ...unhurried,
    expect: patience,
    browser: browsers(),
  },
});
