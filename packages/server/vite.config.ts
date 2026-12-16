import { cloudflare } from '@cloudflare/vite-plugin';
import { defineConfig } from 'vite';

// 5173 belongs to the web client, which is also an allowed origin.
export default defineConfig({
  plugins: [cloudflare()],
  // The Worker answers CORS itself, as it does in production; Vite's own CORS
  // handling would answer preflights first and allow only localhost.
  server: { port: 8787, strictPort: true, cors: false },
});
