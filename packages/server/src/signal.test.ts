import { afterEach, expect, it, vi } from 'vitest';

import { type Client, start, table } from './testing';

const flare = (at: number) => ({ t: 'signal', signal: { flare: at } }) as const;

/** The signals `listener` got until a line of chat from `last` came through. */
async function signalsUntil(last: Client, listener: Client): Promise<unknown[]> {
  last.send({ t: 'chat', text: 'that is all' });
  const got: unknown[] = [];
  for (;;) {
    const msg = await listener.next();
    if (msg.t === 'signal') got.push([msg.from, msg.signal]);
    if (msg.t === 'chat') return got;
  }
}

afterEach(() => {
  vi.useRealTimers();
});

it('passes a signal on to the table, but not a player’s next one straight after', async () => {
  const { players } = await table(2, undefined, 'skyfolk');
  await start(players);
  const [host, ana, ben] = players as [Client, Client, Client];
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
  for (const at of [4, 5, 6]) ana.send(flare(at));
  const first = await signalsUntil(ana, ben);
  expect(first).toEqual([[expect.any(String), { flare: 4 }]]);
  // Someone else is not held up by that.
  host.send(flare(7));
  expect(await signalsUntil(host, ben)).toEqual([[expect.any(String), { flare: 7 }]]);
  vi.setSystemTime(Date.now() + 2_000);
  ana.send(flare(8));
  expect(await signalsUntil(ana, ben)).toEqual([[expect.any(String), { flare: 8 }]]);
});
