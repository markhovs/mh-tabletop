import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

const ORIGINS = ['https://games.markhovs.com', 'http://localhost:5173'];

export default defineConfig(({ mode }) => {
  // Local development only: extra origins from the terminal, such as this
  // machine's address on the network for trying the app on a phone.
  // `npm run dev:lan` sets DEV_ORIGINS for this machine (scripts/dev-lan.ts).
  const extra =
    mode === 'development'
      ? (process.env.DEV_ORIGINS?.split(',').filter(Boolean) ?? [])
      : [];
  return {
    worker: {
      name: 'mh-tabletop-rooms',
      compatibilityDate: '2026-12-08',
      entrypoint,
      env: {
        ALLOWED_ORIGINS: bindings.text([...ORIGINS, ...extra].join(',')),
      },
      exports: {
        Room: exports.durableObject({ storage: 'sqlite' }),
      },
      observability: { enabled: true, traces: { enabled: true } },
    },
  };
});
