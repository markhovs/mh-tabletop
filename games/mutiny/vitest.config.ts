import { defineProject } from 'vitest/config';

export default defineProject({
  test: {
    name: 'mutiny',
    include: ['src/**/*.test.ts'],
    // Whole games are simulated, which takes a while next to everything else.
    testTimeout: 60_000,
  },
});
