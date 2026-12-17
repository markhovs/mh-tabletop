import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

/** The app and its rooms, deployed together from `packages/web`. */
export default defineConfig({
  worker: {
    name: 'owlgames',
    compatibilityDate: '2026-12-08',
    entrypoint,
    // Files that exist, and pages at any address, are served without running the
    // Worker, which keeps them free. It answers the rest: see `src/index.ts`.
    assets: { notFoundHandling: 'single-page-application' },
    env: { ASSETS: bindings.assets() },
    exports: {
      Room: exports.durableObject({ storage: 'sqlite' }),
    },
    observability: { enabled: true, traces: { enabled: true } },
  },
});
