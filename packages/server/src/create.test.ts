import { createExecutionContext } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import { isRoomCode } from '@mh-tabletop/platform';
import { afterEach, expect, it, vi } from 'vitest';

import worker from './index';
import { BASE } from './testing';

/** Opens a table where Cloudflare fails to start the first `failures` rooms. */
async function open(failures: number) {
  const tried: string[] = [];
  const getByName = (code: string) => {
    tried.push(code);
    return tried.length <= failures
      ? { create: async () => Promise.reject(new Error('internal error')) }
      : exports.Room.getByName(code);
  };
  const ctx = Object.assign(Object.create(createExecutionContext()), {
    exports: { Room: { getByName } },
  }) as ExecutionContext;
  const response = await worker.fetch(
    new Request<unknown, IncomingRequestCfProperties>(`${BASE}/rooms`, {
      method: 'POST',
      body: JSON.stringify({ gameId: 'sandbox', hostName: 'Ana' }),
    }),
    env,
    ctx,
  );
  return { response, tried };
}

afterEach(() => vi.restoreAllMocks());

it('opens the table under another code when a room fails to start', async () => {
  const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
  const { response, tried } = await open(1);
  expect(response.status).toBe(201);
  const { code } = (await response.json()) as { code: string };
  expect(isRoomCode(code)).toBe(true);
  expect(tried).toEqual([expect.not.stringMatching(code), code]);
  expect(logged).toHaveBeenCalledExactlyOnceWith(
    JSON.stringify({ event: 'create_failed', error: 'internal error' }),
  );
});

it('says it can’t for now when none of them start', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { response, tried } = await open(Infinity);
  expect(response.status).toBe(503);
  expect(new Set(tried).size).toBe(5);
});
