import type { RoomState } from '@mh-tabletop/platform';
import {
  evictDurableObject,
  runDurableObjectAlarm,
  runInDurableObject,
} from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type Client, connect, createRoom, upgrade } from './testing';

const DAY = 86_400_000;

const stub = (code: string) => exports.Room.getByName(code);

const inRoom = (code: string) =>
  runInDurableObject(stub(code), (_room, state) => ({
    room: state.storage.kv.get<RoomState>('room'),
    alarm: state.storage.getAlarm(),
  })).then(async ({ room, alarm }) => ({ room, alarm: await alarm }));

/** Collects the next `n` messages. */
const take = async (client: Client, n: number) => {
  const out = [];
  for (let i = 0; i < n; i++) out.push(await client.next());
  return out;
};

/** A room with a seated, connected host and `guests` joined players. */
async function table(guests: number, settings?: object) {
  const response = await createRoom({ gameId: 'sandbox', hostName: 'Host', settings });
  const { code, seatSecret } = (await response.json()) as Record<string, string>;
  const host = await connect(code ?? '');
  host.send({ t: 'rejoin', v: 1, seatSecret: seatSecret ?? '' });
  await take(host, 2);
  const players = [host];
  for (let i = 0; i < guests; i++) {
    const guest = await connect(code ?? '');
    guest.send({ t: 'join', v: 1, name: `P${i}` });
    await take(guest, 2);
    for (const p of players) await p.next();
    players.push(guest);
  }
  return { code: code ?? '', seatSecret: seatSecret ?? '', players };
}

/** Readies everyone and starts; returns once every player has seen the game begin. */
async function start(players: Client[]) {
  for (const p of players) {
    p.send({ t: 'ready', ready: true });
    for (const q of players) await q.next();
  }
  players[0]?.send({ t: 'start' });
  for (const p of players) await p.next();
}

afterEach(() => {
  vi.useRealTimers();
});

describe('persistence', () => {
  it('keeps seats and socket bindings after the object is evicted', async () => {
    const { code, players } = await table(1);
    const [host, guest] = players as [Client, Client];
    await evictDurableObject(stub(code));
    host.send({ t: 'ready', ready: true });
    const [toHost, toGuest] = [await host.next(), await guest.next()];
    expect(toHost.t === 'room' && toHost.view.seats.map((s) => s.ready)).toEqual([
      true,
      false,
    ]);
    expect(toGuest.t === 'room' && toGuest.view.you).not.toBe(
      toHost.t === 'room' && toHost.view.you,
    );
  });

  it('stores the room under its code with the expiry alarm', async () => {
    const { code } = await table(0);
    const { room, alarm } = await inRoom(code);
    expect(room?.code).toBe(code);
    expect(alarm).toBe((room?.updatedAt ?? 0) + 14 * DAY);
  });
});

describe('turn alarms', () => {
  it('auto-moves when the turn timer runs out, then arms the next turn', async () => {
    const { code, players } = await table(1, {
      turnTimerSec: 30,
      disconnectGraceSec: 60,
      seatOrder: 'joined',
    });
    await start(players);
    const before = await inRoom(code);
    const deadline = before.room?.turn?.deadline ?? 0;
    expect(before.alarm).toBe(deadline);

    vi.useFakeTimers({ toFake: ['Date'], now: deadline });
    expect(await runDurableObjectAlarm(stub(code))).toBe(true);
    const after = await inRoom(code);
    expect(after.room?.intents).toHaveLength(1);
    expect(after.room?.turn?.deadline).toBe(deadline + 30_000);
    expect(after.alarm).toBe(deadline + 30_000);
    for (const p of players) expect((await p.next()).t).toBe('room');
  });

  it('does nothing for an alarm that rings before the deadline, and re-arms it', async () => {
    const { code, players } = await table(1, {
      turnTimerSec: 30,
      disconnectGraceSec: 60,
      seatOrder: 'joined',
    });
    await start(players);
    const before = await inRoom(code);
    await runInDurableObject(stub(code), (_room, state) =>
      state.storage.setAlarm(Date.now()),
    );
    expect(await runDurableObjectAlarm(stub(code))).toBe(true);
    const after = await inRoom(code);
    expect(after.room).toEqual(before.room);
    expect(after.alarm).toBe(before.room?.turn?.deadline);
  });
});

describe('expiry', () => {
  it('deletes an idle room after 14 days and closes its sockets', async () => {
    const { code, players } = await table(1);
    const { room } = await inRoom(code);
    vi.useFakeTimers({ toFake: ['Date'], now: (room?.updatedAt ?? 0) + 14 * DAY });
    expect(await runDurableObjectAlarm(stub(code))).toBe(true);
    for (const p of players) expect((await p.closed).code).toBe(1000);
    expect(await inRoom(code)).toEqual({ room: undefined, alarm: null });
    expect((await upgrade(code)).status).toBe(404);
  });
});

describe('connections', () => {
  it('closes the replaced socket with 4000 and ignores its late close', async () => {
    const { code, seatSecret, players } = await table(1);
    const [old, guest] = players as [Client, Client];
    const fresh = await connect(code);
    fresh.send({ t: 'rejoin', v: 1, seatSecret });
    await take(fresh, 2);
    await guest.next();
    expect((await old.closed).code).toBe(4000);
    const { room } = await inRoom(code);
    const seat = room?.seats[0];
    expect(seat?.connected).toBe(true);
    // Still delivered to the new socket, and nothing new arrived after the old one closed.
    fresh.send({ t: 'ready', ready: true });
    const view = await fresh.next();
    expect(view.t === 'room' && view.view.seats[0]?.connected).toBe(true);
    expect(fresh.received).toHaveLength(3);
  });

  it('answers a flood once with rate_limited and drops the rest', async () => {
    const { code } = await table(0);
    const client = await connect(code);
    for (let i = 0; i < 25; i++) client.send({ t: 'start' });
    const replies = await take(client, 21);
    const codes = replies.map((m) => (m.t === 'error' ? m.code : m.t));
    expect(codes.slice(0, 20)).toEqual(Array(20).fill('bad_message'));
    expect(codes[20]).toBe('rate_limited');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(client.received).toHaveLength(21);
  });

  it('lets a newcomer in by closing a socket that never joined in time', async () => {
    const { code } = await table(0);
    const idle: Client[] = [];
    // The host holds one socket; the sandbox seats 8, plus 8 spare.
    for (let i = 0; i < 15; i++) idle.push(await connect(code));
    expect((await upgrade(code)).status).toBe(429);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 10_000 });
    const late = await upgrade(code);
    expect(late.status).toBe(101);
    expect((await idle[0]?.closed)?.code).toBe(4001);
  });
});
