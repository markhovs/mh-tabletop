import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineProject } from 'vitest/config';

export default defineProject({
  plugins: [cloudflareTest({ config: true })],
  test: {
    name: 'server',
    include: ['src/**/*.test.ts'],
    // A file's first request loads the whole Worker, which takes seconds right
    // after an install, with every other project starting at once.
    testTimeout: 20_000,
  },
});
