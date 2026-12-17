import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig, mergeConfig } from 'vite';

import { app } from './vite.app.ts';

/** The app and its rooms at one address, in development as in production. */
export default mergeConfig(
  app,
  defineConfig({
    plugins: [cloudflare()],
    server: { port: 5173, strictPort: true },
  }),
);
