import { env, exports } from 'cloudflare:workers';
import { expect, it } from 'vitest';

it('answers the health check with the version it runs', async () => {
  const response = await exports.default.fetch('https://rooms.test/health');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, version: env.VERSION.id });
  expect(env.VERSION.id).not.toBe('');
});
