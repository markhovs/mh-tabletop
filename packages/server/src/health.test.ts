import { env, exports } from 'cloudflare:workers';
import { expect, it } from 'vitest';

import { connect, newRoom } from './testing';

it('answers the health check with the version it runs', async () => {
  const response = await exports.default.fetch('https://rooms.test/health');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, version: env.VERSION.id });
  expect(env.VERSION.id).not.toBe('');
});

it('greets every connection with the version that answers, before anything else', async () => {
  const { code } = await newRoom();
  const first = await connect(code);
  const second = await connect(code);
  for (const client of [first, second]) {
    expect(client.hello).toEqual({ t: 'hello', version: env.VERSION.id });
  }
});
