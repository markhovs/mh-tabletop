import { createExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { expect, it } from 'vitest';

import worker from './index';
import { BASE } from './testing';

/** The app's built files, where any path that isn't one gets the app itself. */
const ASSETS = {
  fetch: async () =>
    new Response('the app', { headers: { 'Content-Type': 'text/html' } }),
} as unknown as Env['ASSETS'];

const get = (path: string, init?: RequestInit<IncomingRequestCfProperties>) =>
  worker.fetch(
    new Request<unknown, IncomingRequestCfProperties>(`${BASE}${path}`, init),
    { ...env, ASSETS },
    createExecutionContext(),
  );

it.each(['/play', '/new/sandbox', '/nowhere'])(
  'shows the app at %s to a browser or link preview that doesn’t say it is opening a page',
  async (path) => {
    const response = await get(path);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('the app');
  },
);

it('says so when a file is missing, rather than sending a page in its place', async () => {
  for (const path of ['/assets/index-old.js', '/favicon.ico', '/wp-login.php']) {
    expect((await get(path)).status, path).toBe(404);
  }
});

it('keeps the rooms’ addresses out of it', async () => {
  for (const path of ['/rooms/nope', '/rooms/ABCD2345/else', '/rooms/']) {
    expect((await get(path)).status, path).toBe(404);
  }
  expect((await get('/play', { method: 'POST' })).status).toBe(404);
});
