import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { projects: ['packages/*', 'games/*', 'games/*/vitest.ui.config.ts'] },
});
