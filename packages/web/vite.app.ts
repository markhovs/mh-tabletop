import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

import { fontPreloads } from './src/build/font-preloads.ts';
import { chunkName } from './src/build/table-scripts.ts';

/** Fetches the main fonts early; see `fontPreloads`. */
function preloadFonts(): Plugin {
  return {
    name: 'owlgames:preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (_html, { bundle }) => fontPreloads(Object.keys(bundle ?? {})),
    },
  };
}

/** How the app itself is built; its tests run without a server beside it. */
export const app = defineConfig({
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: { chunkFileNames: ({ facadeModuleId }) => chunkName(facadeModuleId) },
        },
      },
    },
  },
  plugins: [
    // The router plugin must come before React's.
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    preloadFonts(),
  ],
});
