import { runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import {
  DEFAULT_SETTINGS,
  isRoomCode,
  PROTOCOL_VERSION,
  type RoomState,
} from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import {
  BASE,
  connect,
  createRoom,
  newRoom,
  ORIGIN,
  serve,
  table,
  upgrade,
} from './testing';

const stored = (code: string) =>
  runInDurableObject(exports.Room.getByName(code), (_room, state) =>
    state.storage.kv.get<RoomState>('room'),
  );

/** Pages that are not this app's own: other sites, and near misses of its address. */
const STRANGERS = [
  'https://evil.example',
  'https://rooms.test.evil.example',
  'https://sub.rooms.test',
  'http://rooms.test',
  'https://rooms.test:8443',
  'null',
];

describe('creating a room', () => {
  it('returns a code and the host seat, and the room holds a lobby', async () => {
    const response = await createRoom();
    expect(response.status).toBe(201);
    const body = (await response.json()) as Record<string, string>;
    expect(isRoomCode(body.code ?? '')).toBe(true);
    const room = await stored(body.code ?? '');
    expect(room?.phase).toBe('lobby');
    expect(room?.seats.map((s) => s.id)).toEqual([body.seatId]);
    expect(room?.seats[0]?.secret).toBe(body.seatSecret);
  });

  it('gives the host the owl they chose', async () => {
    const owl = { colour: 6, tufts: 2, eyes: 1, extra: 4 };
    const response = await createRoom({
      gameId: 'sandbox',
      hostName: 'Host',
      hostOwl: owl,
    });
    expect(response.status).toBe(201);
    const { code } = (await response.json()) as { code: string };
    expect((await stored(code))?.seats[0]?.owl).toEqual(owl);
  });

  it('needs no permission for other sites, and gives none', async () => {
    const response = await createRoom();
    expect(response.headers.has('Access-Control-Allow-Origin')).toBe(false);
    const asked = await serve(`${BASE}/rooms`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://evil.example',
        'Access-Control-Request-Method': 'POST',
      },
    });
    expect(asked.status).toBe(403);
  });

  it('refuses an invalid body', async () => {
    for (const body of [
      {},
      { gameId: 'sandbox' },
      { gameId: 'sandbox', hostName: '' },
      { gameId: 'sandbox', hostName: 'Host', extra: 1 },
      {
        gameId: 'sandbox',
        hostName: 'Host',
        hostOwl: { colour: 10, tufts: 0, eyes: 0, extra: 0 },
      },
      { gameId: 'sandbox', hostName: 'Host', settings: { turnTimerSec: 7 } },
      'not json',
    ]) {
      expect((await createRoom(body)).status, JSON.stringify(body)).toBe(400);
    }
  });

  it('takes the game’s own options, and only those', async () => {
    const create = (options: unknown) =>
      createRoom({
        gameId: 'sandbox',
        hostName: 'Host',
        settings: { ...DEFAULT_SETTINGS, options },
      });
    const response = await create({ rounds: 5 });
    expect(response.status).toBe(201);
    const { code } = (await response.json()) as { code: string };
    expect((await stored(code))?.settings.options).toEqual({ rounds: 5 });
    for (const options of [{ rounds: 4 }, { rounds: '5' }, { speed: 1 }]) {
      expect((await create(options)).status, JSON.stringify(options)).toBe(400);
    }
  });

  it('begins with the settings the game suggests, unless others are chosen', async () => {
    const seatOrder = async (settings?: unknown) => {
      const response = await createRoom({
        gameId: 'shootout',
        hostName: 'Host',
        settings,
      });
      const { code } = (await response.json()) as { code: string };
      return (await stored(code))?.settings.seatOrder;
    };
    expect(await seatOrder()).toBe('random');
    expect(await seatOrder(DEFAULT_SETTINGS)).toBe('joined');
  });

  it('refuses an unknown game', async () => {
    for (const gameId of ['chess', 'constructor', '__proto__', 'toString']) {
      expect((await createRoom({ gameId, hostName: 'Host' })).status, gameId).toBe(400);
    }
  });

  it('refuses a body that streams past the size cap', async () => {
    const chunk = new TextEncoder().encode(' '.repeat(1_024));
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent++ < 64) controller.enqueue(chunk);
        else controller.close();
      },
    });
    const response = await serve(`${BASE}/rooms`, {
      method: 'POST',
      headers: { Origin: ORIGIN },
      body,
    });
    expect(response.status).toBe(413);
    expect(sent).toBeLessThan(64);
  });

  it.each(STRANGERS)('refuses a page from %s', async (origin) => {
    expect((await createRoom(undefined, origin)).status).toBe(403);
  });
});

describe('asking about a room', () => {
  it('does not call a room gone when only its game is missing from this server', async () => {
    const { code } = await newRoom();
    await runInDurableObject(exports.Room.getByName(code), (_room, state) => {
      const room = state.storage.kv.get<RoomState>('room');
      if (room !== undefined)
        state.storage.kv.put('room', { ...room, gameId: 'retired' });
    });
    const response = await serve(`${BASE}/rooms/${code}`, {
      headers: { Origin: ORIGIN },
    });
    // A 404 makes browsers forget their seat for good.
    expect(response.status).toBe(503);
    expect((await upgrade(code)).status).toBe(503);
  });

  it('answers this app’s own pages only', async () => {
    const { code } = await newRoom();
    const ask = (headers: Record<string, string>) =>
      serve(`${BASE}/rooms/${code}`, { headers });
    // A page's own GET says nothing about its origin.
    expect((await ask({})).status).toBe(200);
    expect((await ask({ Origin: 'https://evil.example' })).status).toBe(403);
  });
});

describe('connecting', () => {
  it('answers 404 for a malformed code and for a room that does not exist', async () => {
    expect((await upgrade('nope')).status).toBe(404);
    expect((await upgrade('ABCDEFGH')).status).toBe(404);
  });

  it('refuses a socket from another origin or with none', async () => {
    const { code } = await newRoom();
    for (const origin of [...STRANGERS, null]) {
      expect((await upgrade(code, origin)).status, String(origin)).toBe(403);
    }
  });

  it('works at whatever address it is opened', async () => {
    const { code } = await newRoom();
    const at = 'http://192.168.1.20:5173';
    const response = await serve(`${at}/rooms/${code}/ws`, {
      headers: { Upgrade: 'websocket', Origin: at },
    });
    expect(response.status).toBe(101);
    response.webSocket?.accept();
    response.webSocket?.close();
  });

  it('welcomes the host back with their secret, then sends the room', async () => {
    const { code, seatId, seatSecret } = await newRoom();
    const host = await connect(code);
    host.send({ t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret });
    expect(await host.next()).toEqual({ t: 'welcome', seatId, seatSecret });
    const room = await host.next();
    expect(room.t === 'room' && room.view.you).toBe(seatId);
  });

  it('sends each player their own view when someone joins', async () => {
    const { code, seatId, seatSecret } = await newRoom();
    const host = await connect(code);
    host.send({ t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret });
    await host.next();
    await host.next();
    const guest = await connect(code);
    guest.send({ t: 'join', v: PROTOCOL_VERSION, page: 'guest-page', name: 'Ana' });
    const welcome = await guest.next();
    if (welcome.t !== 'welcome') throw new Error(welcome.t);
    const [hostView, guestView] = [await host.next(), await guest.next()];
    expect(hostView.t === 'room' && hostView.view.you).toBe(seatId);
    expect(guestView.t === 'room' && guestView.view.you).toBe(welcome.seatId);
    // Each secret only ever went back to its own seat, in its welcome.
    const has = (msgs: unknown[], secret: string) =>
      JSON.stringify(msgs).includes(secret);
    expect(has(host.received, welcome.seatSecret)).toBe(false);
    expect(has(guest.received, seatSecret)).toBe(false);
    expect(has(host.received.slice(1), seatSecret)).toBe(false);
  });

  it('refuses an oversized or binary frame', async () => {
    const { code } = await newRoom();
    const client = await connect(code);
    client.send(JSON.stringify({ t: 'chat', text: 'x'.repeat(16_385) }));
    expect(await client.next()).toMatchObject({
      t: 'error',
      code: 'bad_message',
      of: 'chat',
    });
    client.send(new TextEncoder().encode('{"t":"start"}').buffer);
    expect(await client.next()).toMatchObject({
      t: 'error',
      code: 'bad_message',
      of: null,
    });
  });

  it('closes the socket after the player leaves', async () => {
    const { code, seatSecret } = await newRoom();
    const host = await connect(code);
    host.send({ t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret });
    await host.next();
    host.send({ t: 'leave' });
    expect((await host.closed).code).toBe(1000);
  });
});

describe('describing a room', () => {
  const info = (code: string, origin: string | null = ORIGIN) =>
    serve(`${BASE}/rooms/${code}`, {
      headers: origin === null ? {} : { Origin: origin },
    });

  it('tells a joining player what the table is, without secrets or who is there', async () => {
    const { code, seatSecret } = await table(0);
    const response = await info(code);
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      gameId: 'sandbox',
      phase: 'lobby',
      seats: 1,
      maxPlayers: 10,
      away: [],
      watching: true,
      password: false,
      deserted: null,
    });
    expect(text).not.toContain('Host');
    expect(text).not.toContain(seatSecret);
  });

  it('tells as many seats as the table’s options allow', async () => {
    const seats = async (options: object) => {
      const created = await createRoom({
        gameId: 'shootout',
        hostName: 'Host',
        settings: { ...DEFAULT_SETTINGS, options },
      });
      const { code } = (await created.json()) as { code: string };
      return ((await (await info(code)).json()) as { maxPlayers: number }).maxPlayers;
    };
    expect(await seats({})).toBe(7);
    expect(await seats({ cowtown: true })).toBe(8);
  });

  it('answers 404 for an unknown or malformed code', async () => {
    expect((await info('ABCDEFGH')).status).toBe(404);
    expect((await info('nope')).status).toBe(404);
  });

  it('refuses another origin', async () => {
    const { code } = await newRoom();
    expect((await info(code, 'https://evil.example')).status).toBe(403);
  });
});
