import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

import { fontPreloads } from './src/build/font-preloads.ts';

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

/**
 * Static hosts answer unknown paths with 404.html; making it the app itself
 * lets the router show the right page for any link.
 */
function spaFallback(): Plugin {
  return {
    name: 'owlgames:spa-fallback',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const index = bundle['index.html'];
      if (index?.type !== 'asset') throw new Error('index.html was not built');
      this.emitFile({ type: 'asset', fileName: '404.html', source: index.source });
    },
  };
}

export default defineConfig({
  plugins: [
    // The router plugin must come before React's.
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    preloadFonts(),
    spaFallback(),
  ],
  server: { port: 5173, strictPort: true },
});
