import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'mh-tabletop-rooms',
    compatibilityDate: '2026-12-08',
    entrypoint,
    env: {
      ALLOWED_ORIGINS: bindings.text('https://games.markhovs.com,http://localhost:5173'),
    },
    exports: {
      Room: exports.durableObject({ storage: 'sqlite' }),
    },
    observability: { enabled: true, traces: { enabled: true } },
  },
});
