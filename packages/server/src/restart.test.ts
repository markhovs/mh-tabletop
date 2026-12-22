import { runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { PROTOCOL_VERSION, type RoomState } from '@mh-tabletop/platform';
import { expect, it } from 'vitest';

import { connect, start, table } from './testing';

/** A restart, such as for an update: every connection is gone, and no close event says so. */
const restart = (code: string) =>
  runInDurableObject(exports.Room.getByName(code), (_room, ctx) => ctx.abort()).catch(
    () => {},
  );

it('knows after a restart that nobody is here until they come back', async () => {
  const { code, seatSecret, players } = await table(1);
  await start(players);
  for (let i = 0; i < 8; i++) {
    const watcher = await connect(code);
    watcher.send({ t: 'watch', v: PROTOCOL_VERSION, page: `page-${i}-x`, name: `W${i}` });
    await watcher.next();
  }
  await restart(code);

  const room = exports.Room.getByName(code);
  expect(await room.info()).toMatchObject({
    away: [{ name: 'Host' }, { name: 'P0' }],
    watching: true,
  });
  const host = await connect(code);
  host.send({ t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret });
  await host.next();
  const msg = await host.next();
  if (msg.t !== 'room') throw new Error(`expected a view, got ${msg.t}`);
  expect(msg.view.watchers).toEqual([]);
  expect(msg.view.seats.map((s) => s.connected)).toEqual([true, false]);
});

it('says a game is over once an update has changed its rules', async () => {
  const { code, players } = await table(1);
  await start(players);
  const room = exports.Room.getByName(code);
  // Everyone went away before the update came.
  for (const { ws } of players) ws.close(1000);
  await expect
    .poll(async () => await room.info())
    .toMatchObject({ phase: 'playing', away: [{ name: 'Host' }, { name: 'P0' }] });
  await runInDurableObject(room, (_room, ctx) => {
    const saved = ctx.storage.kv.get<RoomState>('room');
    ctx.storage.kv.put('room', { ...saved, gameVersion: 0 });
  });
  await restart(code);
  expect(await exports.Room.getByName(code).info()).toMatchObject({ phase: 'finished' });
});
