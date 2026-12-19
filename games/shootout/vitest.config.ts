import { defineProject } from 'vitest/config';

export default defineProject({
  test: { name: 'shootout', include: ['src/**/*.test.ts'] },
});
