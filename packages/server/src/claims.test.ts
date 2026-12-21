import { evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { PROTOCOL_VERSION, type RoomState, type RoomView } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { BASE, type Client, connect, ORIGIN, serve, start, table } from './testing';

const stub = (code: string) => exports.Room.getByName(code);
const stored = async (code: string) => {
  const room = await runInDurableObject(stub(code), (_room, state) =>
    state.storage.kv.get<RoomState>('room'),
  );
  if (room === undefined) throw new Error('the room is stored');
  return room;
};
const describeRoom = async (code: string) => {
  const response = await serve(`${BASE}/rooms/${code}`, {
    headers: { Origin: ORIGIN },
  });
  return response.json() as Promise<{ away: Array<{ id: string; name: string }> }>;
};

/** The next room view a client receives. */
async function nextView(client: Client): Promise<RoomView<unknown>> {
  const msg = await client.next();
  if (msg.t !== 'room') throw new Error(`expected a view, got ${msg.t}`);
  return msg.view;
}

/** A running game whose second player's device is gone, and a new device asking for the seat. */
async function asking() {
  const { code, players } = await table(1);
  const [host, guest] = players as [Client, Client];
  await start(players);
  const welcome = guest.received.find((m) => m.t === 'welcome');
  if (welcome?.t !== 'welcome') throw new Error('the guest has a seat');
  guest.ws.close(1000);
  await nextView(host);
  const tablet = await connect(code);
  tablet.send({
    t: 'claim',
    v: PROTOCOL_VERSION,
    page: 'tablet-page',
    seatId: welcome.seatId,
  });
  const view = await nextView(host);
  const claim = view.claims[0]?.id ?? '';
  return { code, host, tablet, claim, seatId: welcome.seatId, old: welcome.seatSecret };
}

describe('moving a seat to another device', () => {
  it('tells anyone with the code whose seats are waiting for them, and nothing more', async () => {
    const { code, players } = await table(1);
    expect((await describeRoom(code)).away).toEqual([]);
    const [host, guest] = players as [Client, Client];
    await start(players);
    guest.ws.close(1000);
    const view = await nextView(host);
    const seat = view.seats.find((s) => !s.connected);
    // With their owl, so whoever asks sees whose seat it is.
    expect((await describeRoom(code)).away).toEqual([
      { id: seat?.id, name: 'P0', owl: seat?.owl, open: false },
    ]);
  });

  it('seats the new device once the host allows it', async () => {
    const { host, tablet, claim, seatId, old, code } = await asking();
    host.send({ t: 'admit', claim, allow: true });
    const welcome = await tablet.next();
    expect(welcome).toMatchObject({ t: 'welcome', seatId });
    expect(welcome.t === 'welcome' && welcome.seatSecret).not.toBe(old);
    const view = await nextView(tablet);
    expect(view).toMatchObject({ you: seatId, phase: 'playing', claims: [] });
    // The new device speaks for the seat from here on.
    await nextView(host);
    tablet.send({ t: 'chat', text: 'back' });
    expect(await host.next()).toMatchObject({ t: 'chat', from: seatId });
    tablet.ws.close(1000);
    expect((await nextView(host)).seats.find((s) => s.id === seatId)?.connected).toBe(
      false,
    );
    expect((await stored(code)).claims).toEqual([]);
  });

  it('keeps the request while the room sleeps', async () => {
    const { code, host, tablet, claim, seatId } = await asking();
    await evictDurableObject(stub(code));
    host.send({ t: 'admit', claim, allow: true });
    expect(await tablet.next()).toMatchObject({ t: 'welcome', seatId });
  });

  it('drops the request when the new device goes away', async () => {
    const { host, tablet } = await asking();
    tablet.ws.close(1000);
    expect((await nextView(host)).claims).toEqual([]);
  });

  it('changes nothing when the new device vanished before the answer came', async () => {
    const { code, host, claim, seatId, old } = await asking();
    // Its connection is gone, but the room never heard it close.
    await runInDurableObject(stub(code), (_room, state) => {
      const room = state.storage.kv.get<RoomState>('room') as RoomState;
      state.storage.kv.put('room', {
        ...room,
        claims: room.claims.map((c) => ({ ...c, conn: 'conn-vanished' })),
      });
    });
    host.send({ t: 'admit', claim, allow: true });
    expect((await nextView(host)).claims).toEqual([]);
    // So the device the seat was on can still walk straight back in.
    const phone = await connect(code);
    phone.send({ t: 'rejoin', v: PROTOCOL_VERSION, page: 'phone-page', seatSecret: old });
    expect(await phone.next()).toMatchObject({ t: 'welcome', seatId });
  });
});
