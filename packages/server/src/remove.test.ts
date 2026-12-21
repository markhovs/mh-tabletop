import { evictDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { PROTOCOL_VERSION, type RoomView } from '@mh-tabletop/platform';
import { expect, it } from 'vitest';

import { BASE, type Client, connect, ORIGIN, serve, start, table } from './testing';

const seatOf = (client: Client) => {
  const welcome = client.received.find((m) => m.t === 'welcome');
  if (welcome?.t !== 'welcome') throw new Error('the player has a seat');
  return welcome;
};

/** The next room view a client receives. */
async function nextView(client: Client): Promise<RoomView<unknown>> {
  const msg = await client.next();
  if (msg.t !== 'room') throw new Error(`expected a view, got ${msg.t}`);
  return msg.view;
}

it('tells a removed player why, closes their socket, and keeps them out after a sleep', async () => {
  const { code, players } = await table(2);
  const [host, , ben] = players as [Client, Client, Client];
  await start(players);
  const { seatId, seatSecret } = seatOf(ben);
  host.send({ t: 'remove', id: seatId });
  expect(await ben.next()).toMatchObject({ t: 'error', code: 'removed' });
  await ben.closed;
  await nextView(host);

  await evictDurableObject(exports.Room.getByName(code));
  const back = await connect(code);
  back.send({ t: 'rejoin', v: PROTOCOL_VERSION, page: 'ben-page', seatSecret });
  expect(await back.next()).toMatchObject({ t: 'error', code: 'bad_secret' });
});

it('offers the empty seat to newcomers, and seats one when the host agrees', async () => {
  const { code, players } = await table(2);
  const [host, , ben] = players as [Client, Client, Client];
  await start(players);
  const { seatId } = seatOf(ben);
  host.send({ t: 'remove', id: seatId });
  await nextView(host);
  const info = await serve(`${BASE}/rooms/${code}`, {
    headers: { Origin: ORIGIN },
  });
  expect(await info.json()).toMatchObject({
    seats: 2,
    away: [{ id: seatId, name: 'P1', owl: expect.any(Object), open: true }],
  });

  const dana = await connect(code);
  dana.send({
    t: 'claim',
    v: PROTOCOL_VERSION,
    page: 'dana-page',
    seatId,
    name: 'Dana',
  });
  const claim = (await nextView(host)).claims[0];
  expect(claim?.name).toBe('Dana');
  host.send({ t: 'admit', claim: claim?.id ?? '', allow: true });
  expect(await dana.next()).toMatchObject({ t: 'welcome', seatId });
  const view = await nextView(dana);
  expect(view.seats.find((s) => s.id === seatId)).toMatchObject({
    name: 'Dana',
    open: false,
    connected: true,
  });
});
