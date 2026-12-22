import {
  evictDurableObject,
  runDurableObjectAlarm,
  runInDurableObject,
} from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { sandboxGame } from '@mh-tabletop/game-sandbox';
import type { RoomState } from '@mh-tabletop/platform';
import { DEFAULT_SETTINGS, PROTOCOL_VERSION } from '@mh-tabletop/platform';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Client, connect, start, table, take, upgrade } from './testing';

const DAY = 86_400_000;

const stub = (code: string) => exports.Room.getByName(code);

const inRoom = (code: string) =>
  runInDurableObject(stub(code), (_room, state) => ({
    room: state.storage.kv.get<RoomState>('room'),
    alarm: state.storage.getAlarm(),
  })).then(async ({ room, alarm }) => ({ room, alarm: await alarm }));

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

describe('keepalive', () => {
  it('answers ping with pong without touching the room or the rate limit', async () => {
    const { code, players } = await table(0);
    const [host] = players as [Client];
    const before = await inRoom(code);
    const pongs: string[] = [];
    host.ws.addEventListener('message', (event) => {
      if (event.data === 'pong') pongs.push(event.data);
    });
    for (let i = 0; i < 25; i++) host.ws.send('ping');
    host.send({ t: 'chat', text: 'still here' });
    expect(await host.next()).toMatchObject({ t: 'chat', text: 'still here' });
    expect(pongs).toHaveLength(25);
    expect((await inRoom(code)).room).toEqual(before.room);
  });
});

describe('a room saved by an older version', () => {
  const age = (code: string) =>
    runInDurableObject(stub(code), (_room, state) => {
      const {
        gameNumber: _,
        claims: __,
        moves: ___,
        settings: { options: ____, ...settings },
        ...older
      } = state.storage.kv.get<RoomState>('room') as RoomState;
      state.storage.kv.put('room', { ...older, settings });
    });

  it('counts its running game as the first', async () => {
    const { code, players } = await table(1);
    const [host] = players as [Client, Client];
    await start(players);
    await age(code);
    host.send({ t: 'leave' });
    await host.closed;
    expect((await inRoom(code)).room?.gameNumber).toBe(1);
  });

  it('starts with the options its game has by default', async () => {
    const { code, players } = await table(1);
    const [host] = players as [Client, Client];
    await age(code);
    await start(players);
    expect(host.received.at(-1)).toMatchObject({
      t: 'room',
      view: { phase: 'playing', settings: { options: {} } },
    });
  });

  it('counts from the start when it is still in the lobby', async () => {
    const { code, players } = await table(1);
    const [host] = players as [Client, Client];
    await age(code);
    host.send({ t: 'ready', ready: true });
    expect(await host.next()).toMatchObject({ t: 'room', view: { gameNumber: 0 } });
  });
});

describe('storage writes', () => {
  it('leaves the alarm alone for messages that change nothing', async () => {
    const { code, players } = await table(1);
    const [host, guest] = players as [Client, Client];
    const writes = await runInDurableObject(stub(code), (_room, state) => {
      const spy = vi.spyOn(state.storage, 'setAlarm');
      return () => spy.mock.calls.length;
    });
    host.send({ t: 'chat', text: 'hi' });
    await host.next();
    await guest.next();
    guest.send({ t: 'start' });
    expect(await guest.next()).toMatchObject({ t: 'error', code: 'not_host' });
    expect(writes()).toBe(0);
    host.send({ t: 'ready', ready: true });
    await host.next();
    expect(writes()).toBe(1);
  });
});

describe('turn alarms', () => {
  it('auto-moves when the turn timer runs out, then arms the next turn', async () => {
    const { code, players } = await table(1, { ...DEFAULT_SETTINGS, turnTimerSec: 30 });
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
    const { code, players } = await table(1, { ...DEFAULT_SETTINGS, turnTimerSec: 30 });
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

describe('the host’s alarm', () => {
  it('hands the role on in a lobby where nothing else happens', async () => {
    const { code, players } = await table(1);
    const [host, guest] = players as [Client, Client];
    host.ws.close(1000);
    await guest.next();
    const before = await inRoom(code);
    const due = before.room?.hostDeadline ?? 0;
    expect(before.alarm).toBe(due);
    await evictDurableObject(stub(code));
    vi.useFakeTimers({ toFake: ['Date'], now: due });
    expect(await runDurableObjectAlarm(stub(code))).toBe(true);
    const msg = await guest.next();
    if (msg.t !== 'room') throw new Error(`expected a view, got ${msg.t}`);
    expect(msg.view.hostSeatId).toBe(msg.view.you);
    expect((await inRoom(code)).alarm).toBe(due + 14 * DAY);
  });

  it('rings before a later turn, which still gets its own time', async () => {
    const { code, players } = await table(2, {
      ...DEFAULT_SETTINGS,
      turnTimerSec: 120,
      disconnectGraceSec: 0,
    });
    await start(players);
    const turn = (await inRoom(code)).room?.turn?.deadline ?? 0;
    players[0]?.ws.close(1000);
    await players[1]?.next();
    const handover = (await inRoom(code)).room?.hostDeadline ?? 0;
    expect((await inRoom(code)).alarm).toBe(handover);
    vi.useFakeTimers({ toFake: ['Date'], now: handover });
    expect(await runDurableObjectAlarm(stub(code))).toBe(true);
    const after = await inRoom(code);
    expect(after.room?.intents).toEqual([]);
    expect(after.alarm).toBe(turn);
  });
});

describe('a game that throws', () => {
  it('still keeps the room’s expiry when its automatic move throws', async () => {
    const { code, players } = await table(1, { ...DEFAULT_SETTINGS, turnTimerSec: 30 });
    await start(players);
    const before = await inRoom(code);
    const spy = vi.spyOn(sandboxGame, 'autoMove').mockImplementation(() => {
      throw new Error('broken');
    });
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    let logged: unknown[][] = [];
    try {
      vi.useFakeTimers({ toFake: ['Date'], now: before.room?.turn?.deadline ?? 0 });
      expect(await runDurableObjectAlarm(stub(code))).toBe(true);
    } finally {
      logged = [...quiet.mock.calls];
      spy.mockRestore();
      quiet.mockRestore();
    }
    const after = await inRoom(code);
    expect(after.room).toEqual(before.room);
    expect(after.alarm).toBe((before.room?.updatedAt ?? 0) + 14 * DAY);
    expect(logged).toHaveLength(1);
  });

  it('answers illegal to the sender and keeps the room when a move throws', async () => {
    const { code, players } = await table(1);
    await start(players);
    const before = await inRoom(code);
    const spy = vi.spyOn(sandboxGame, 'apply').mockImplementation(() => {
      throw new Error('broken');
    });
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    let logged: unknown[][] = [];
    // Seats keep join order, so the host moves first.
    const host = players[0] as Client;
    try {
      host.send({ t: 'intent', intent: { type: 'pass' } });
      expect(await host.next()).toMatchObject({
        t: 'error',
        code: 'illegal',
        of: 'intent',
      });
    } finally {
      logged = [...quiet.mock.calls];
      spy.mockRestore();
      quiet.mockRestore();
    }
    expect((await inRoom(code)).room).toEqual(before.room);
    expect(logged).toHaveLength(1);
    const line = String(logged[0]?.[0]);
    expect(line).toContain('reduce_failed');
    for (const seat of before.room?.seats ?? []) expect(line).not.toContain(seat.secret);
  });
});

describe('a game that is no longer offered', () => {
  it('keeps only the expiry alarm for its rooms', async () => {
    const { code } = await table(0);
    const { room } = await inRoom(code);
    const now = Date.now();
    await runInDurableObject(stub(code), async (_room, state) => {
      state.storage.kv.put('room', {
        ...room,
        gameId: 'retired',
        phase: 'playing',
        turn: { key: '0', startedAt: now, deadline: now },
      });
      await state.storage.setAlarm(now);
    });
    expect(await runDurableObjectAlarm(stub(code))).toBe(true);
    expect((await inRoom(code)).alarm).toBe((room?.updatedAt ?? 0) + 14 * DAY);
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
    fresh.send({ t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret });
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

  it('refuses a page that comes back by itself after another page took its seat', async () => {
    const { code, seatSecret, players } = await table(1);
    const [, guest] = players as [Client, Client];
    // Another page takes the host's seat on purpose.
    const other = await connect(code);
    other.send({
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'other-page',
      seatSecret,
      takeover: true,
    });
    await take(other, 2);
    await guest.next();
    // The first page reconnects by itself.
    const stale = await connect(code);
    stale.send({ t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret });
    const refused = await stale.next();
    expect(refused.t === 'error' && refused.code).toBe('replaced');
    expect((await stale.closed).code).toBe(4000);
    const { room } = await inRoom(code);
    expect(room?.seats[0]?.holder).toBe('other-page');
    other.send({ t: 'ready', ready: true });
    const view = await other.next();
    expect(view.t === 'room' && view.view.seats[0]?.ready).toBe(true);
  });

  it('answers a flood once with rate_limited and drops the rest', async () => {
    const { code } = await table(0);
    const client = await connect(code);
    for (let i = 0; i < 25; i++) client.send({ t: 'start' });
    const replies = await take(client, 21);
    const codes = replies.map((m) => (m.t === 'error' ? m.code : m.t));
    expect(codes.slice(0, 20)).toEqual(Array(20).fill('bad_message'));
    expect(replies[20]).toMatchObject({ code: 'rate_limited', of: 'start' });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(client.received).toHaveLength(21);
  });

  it('answers every message to the table it drops in a flood', async () => {
    const { code } = await table(0);
    const client = await connect(code);
    for (let i = 0; i < 23; i++) client.send({ t: 'chat', text: `line ${i}` });
    const replies = await take(client, 23);
    expect(replies.slice(20)).toEqual(
      Array(3).fill(expect.objectContaining({ code: 'rate_limited', of: 'chat' })),
    );
  });

  it('lets a newcomer in by closing a socket that never joined in time', async () => {
    const { code } = await table(0);
    const idle: Client[] = [];
    // The host holds one socket; the sandbox seats 10, with 8 watching and 8 spare.
    for (let i = 0; i < 25; i++) idle.push(await connect(code));
    expect((await upgrade(code)).status).toBe(429);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 10_000 });
    const late = await upgrade(code);
    expect(late.status).toBe(101);
    // Sockets opened in the same millisecond tie; any one of the idle ones may go.
    const closed = await Promise.race(idle.map((c) => c.closed));
    expect(closed.code).toBe(4001);
  });
});
