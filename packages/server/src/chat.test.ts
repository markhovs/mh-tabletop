import { evictDurableObject, runDurableObjectAlarm } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import {
  type ChatLine,
  PROTOCOL_VERSION,
  type ServerMessage,
} from '@mh-tabletop/platform';
import { afterEach, expect, it, vi } from 'vitest';

import { type Client, connect, newRoom, start, table } from './testing';

const v = PROTOCOL_VERSION;
const stub = (code: string) => exports.Room.getByName(code);

/** Messages until the chat log, or until the client's own words come back when there is none. */
async function logFor(client: Client): Promise<ChatLine[] | null> {
  client.send({ t: 'chat', text: 'that is all' });
  for (;;) {
    const msg: ServerMessage = await client.next();
    if (msg.t === 'chat_log') return msg.lines;
    if (msg.t === 'chat' && msg.text === 'that is all') return null;
  }
}

async function say(client: Client, texts: string[], listeners: Client[]) {
  for (const text of texts) {
    client.send({ t: 'chat', text });
    for (const listener of listeners) {
      while ((await listener.next()).t !== 'chat') {}
    }
  }
}

const back = async (code: string, seatSecret: string) => {
  const client = await connect(code);
  client.send({ t: 'rejoin', v, page: 'test-page', seatSecret });
  return client;
};

afterEach(() => {
  vi.useRealTimers();
});

it('gives a player who reloads what was said, also after a sleep', async () => {
  const { code, seatSecret, players } = await table(1);
  const [host, guest] = players as [Client, Client];
  await say(guest, ['hi', 'your turn'], [host, guest]);
  await say(host, ['ok'], [host, guest]);
  await evictDurableObject(stub(code));
  const lines = await logFor(await back(code, seatSecret));
  expect(lines?.map((l) => [l.name, l.text])).toEqual([
    ['P0', 'hi'],
    ['P0', 'your turn'],
    ['Host', 'ok'],
  ]);
  // The very lines everyone got, so nothing shows twice.
  const live = host.received.filter((m) => m.t === 'chat').map((m) => m.id);
  expect(lines?.map((l) => l.id)).toEqual(live);
});

it('gives it to newcomers and watchers, and to no one who isn’t in', async () => {
  const { code, players } = await table(1);
  const [host] = players as [Client, Client];
  await say(host, ['welcome all'], [host]);
  const dana = await connect(code);
  dana.send({ t: 'join', v, page: 'dana-page', name: 'Dana' });
  expect((await logFor(dana))?.map((l) => l.text)).toEqual(['welcome all']);
  await start([...players]);
  const wim = await connect(code);
  wim.send({ t: 'watch', v, page: 'wim-page', name: 'Wim' });
  expect((await logFor(wim))?.at(0)?.text).toBe('welcome all');
  const stranger = await connect(code);
  stranger.send({ t: 'chat', text: 'let me in' });
  expect(await stranger.next()).toMatchObject({ t: 'error', code: 'bad_message' });
  expect(stranger.received).toHaveLength(1);
});

it('has nothing to give at a quiet table', async () => {
  const { code, seatSecret } = await newRoom();
  expect(await logFor(await back(code, seatSecret))).toBeNull();
});

it('keeps the last hundred lines', async () => {
  const { code, seatSecret, players } = await table(0);
  const [host] = players as [Client];
  vi.useFakeTimers({ toFake: ['Date'] });
  for (let i = 0; i < 101; i++) {
    // Past the limit on messages per connection, ten at a time.
    if (i % 10 === 0) vi.setSystemTime(Date.now() + 10_001);
    await say(host, [`line ${i}`], [host]);
  }
  const lines = await logFor(await back(code, seatSecret));
  expect(lines).toHaveLength(100);
  expect(lines?.[0]?.text).toBe('line 1');
});

it('goes when the room goes', async () => {
  const { code, seatSecret, players } = await table(0);
  await say(players[0] as Client, ['bye'], [players[0] as Client]);
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 15 * 86_400_000 });
  expect(await runDurableObjectAlarm(stub(code))).toBe(true);
  expect(await stub(code).info()).toBeNull();
  const created = await stub(code).create({
    code,
    gameId: 'sandbox',
    hostName: 'Next',
    settings: {
      turnTimerSec: 0,
      disconnectGraceSec: 60,
      seatOrder: 'joined',
      watching: true,
      options: {},
    },
  });
  expect(created?.seatSecret).not.toBe(seatSecret);
  expect(await logFor(await back(code, created?.seatSecret ?? ''))).toBeNull();
});
