import { evictDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { PROTOCOL_VERSION, type RoomView } from '@mh-tabletop/platform';
import { expect, it } from 'vitest';

import { BASE, type Client, connect, ORIGIN, serve, start, table } from './testing';

/** The next room view a client receives. */
async function nextView(client: Client): Promise<RoomView<unknown>> {
  const msg = await client.next();
  if (msg.t !== 'room') throw new Error(`expected a view, got ${msg.t}`);
  return msg.view;
}

async function watching() {
  const { code, players } = await table(1);
  const [host, guest] = players as [Client, Client];
  await start(players);
  const wim = await connect(code);
  wim.send({ t: 'watch', v: PROTOCOL_VERSION, page: 'wim-page', name: 'Wim' });
  const view = await nextView(wim);
  await nextView(host);
  await nextView(guest);
  return { code, host, guest, wim, view };
}

const canWatch = async (code: string) => {
  const response = await serve(`${BASE}/rooms/${code}`, {
    headers: { Origin: ORIGIN },
  });
  return ((await response.json()) as { watching: boolean }).watching;
};

it('keeps a watcher through the room’s sleep, and hears them', async () => {
  const { code, host, wim, view } = await watching();
  expect(view.watchers).toEqual([{ id: view.watcher, name: 'Wim', next: false }]);
  await evictDurableObject(exports.Room.getByName(code));
  wim.send({ t: 'chat', text: 'still here' });
  for (const client of [host, wim]) {
    expect(await client.next()).toMatchObject({
      t: 'chat',
      name: 'Wim',
      watching: true,
      text: 'still here',
    });
  }
  host.send({ t: 'chat', text: 'hi Wim' });
  expect(await wim.next()).toMatchObject({ name: 'Host', watching: false });
});

it('forgets a watcher whose socket closes', async () => {
  const { host, wim } = await watching();
  wim.ws.close(1000);
  expect((await nextView(host)).watchers).toEqual([]);
});

it('closes a watcher’s socket when they leave or are removed', async () => {
  const { code, host, guest, wim, view } = await watching();
  host.send({ t: 'remove', id: view.watcher ?? '' });
  expect(await wim.next()).toMatchObject({ t: 'error', code: 'removed' });
  await wim.closed;
  await nextView(host);
  await nextView(guest);
  const xan = await connect(code);
  xan.send({ t: 'watch', v: PROTOCOL_VERSION, page: 'xan-page', name: 'Xan' });
  await nextView(xan);
  xan.send({ t: 'leave' });
  await xan.closed;
});

it('says whether there is a place to watch from', async () => {
  const { code, players } = await table(1);
  expect(await canWatch(code)).toBe(true);
  for (let i = 0; i < 8; i++) {
    const watcher = await connect(code);
    watcher.send({ t: 'watch', v: PROTOCOL_VERSION, page: `page-${i}-x`, name: `W${i}` });
    await nextView(watcher);
  }
  expect(await canWatch(code)).toBe(false);
  // A full gallery leaves room for the players' own connections.
  expect(players).toHaveLength(2);
  const tablet = await connect(code);
  tablet.send({ t: 'join', v: PROTOCOL_VERSION, page: 'dana-page', name: 'Dana' });
  expect(await tablet.next()).toMatchObject({ t: 'welcome' });
});
