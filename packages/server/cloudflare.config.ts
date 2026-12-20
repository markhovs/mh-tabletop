import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

/** The app and its rooms, deployed together from `packages/web`. */
export default defineConfig({
  worker: {
    name: 'owlgames',
    compatibilityDate: '2026-12-08',
    entrypoint,
    // The only live address. Pull requests still get test addresses on workers.dev.
    domains: ['games.markhovs.com'],
    workersDev: false,
    previewUrls: true,
    // Files that exist, and pages at any address, are served without running the
    // Worker, which keeps them free. It answers the rest: see `src/index.ts`.
    assets: { notFoundHandling: 'single-page-application' },
    env: {
      ASSETS: bindings.assets(),
      // Which version answers, so a deploy can tell when it is live everywhere.
      VERSION: bindings.versionMetadata(),
      // Per visitor and minute, in each Cloudflare location. A visitor is one
      // connection to the internet: a whole evening of friends on one Wi-Fi stays
      // well below these; a script trying codes or filling the day's quota doesn't.
      NEW_TABLES: bindings.rateLimit({
        namespace: '1001',
        simple: { limit: 30, period: 60 },
      }),
      LOOKUPS: bindings.rateLimit({
        namespace: '1002',
        simple: { limit: 300, period: 60 },
      }),
      CONNECTIONS: bindings.rateLimit({
        namespace: '1003',
        simple: { limit: 120, period: 60 },
      }),
    },
    exports: {
      Room: exports.durableObject({ storage: 'sqlite' }),
    },
    observability: { enabled: true, traces: { enabled: true } },
  },
});
