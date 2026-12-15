import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { defineProject } from 'vitest/config';

export default defineProject({
  plugins: [cloudflareTest({ config: true })],
  test: { name: 'server', include: ['src/**/*.test.ts'] },
});
