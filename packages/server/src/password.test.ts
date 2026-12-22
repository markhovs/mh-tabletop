import { evictDurableObject, runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import {
  type ClientMessage,
  PROTOCOL_VERSION,
  type RoomState,
  type RoomView,
} from '@mh-tabletop/platform';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { hashPassword, passwordMatches } from './password';
import {
  BASE,
  type Client,
  connect,
  createRoom,
  ORIGIN,
  serve,
  start,
  table,
} from './testing';

const v = PROTOCOL_VERSION;
const stub = (code: string) => exports.Room.getByName(code);
const stored = (code: string) =>
  runInDurableObject(stub(code), (_room, state) =>
    state.storage.kv.get<RoomState>('room'),
  );
const asksForOne = async (code: string) => {
  const response = await serve(`${BASE}/rooms/${code}`, {
    headers: { Origin: ORIGIN },
  });
  return ((await response.json()) as { password: boolean }).password;
};

/** The next room view a client receives. */
async function nextView(client: Client): Promise<RoomView<unknown>> {
  const msg = await client.next();
  if (msg.t !== 'room') throw new Error(`expected a view, got ${JSON.stringify(msg)}`);
  return msg.view;
}

/** A table with a guest and the password "open sesame". */
async function locked() {
  const { code, players } = await table(1);
  const [host, guest] = players as [Client, Client];
  host.send({ t: 'password', password: 'open sesame' });
  expect((await nextView(host)).password).toBe(true);
  await nextView(guest);
  return { code, host, guest, players };
}

const joining = (password?: string): ClientMessage => ({
  t: 'join',
  v,
  page: 'dana-page',
  name: 'Dana',
  ...(password === undefined ? {} : { password }),
});

/** What a new connection is told when it sends `msg`. */
async function answer(code: string, msg: ClientMessage) {
  const client = await connect(code);
  client.send(msg);
  const first = await client.next();
  client.ws.close(1000);
  return first.t === 'error' ? first.code : first.t;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('hashing', () => {
  it('recognises the password and nothing else', async () => {
    const hash = await hashPassword('open sesame');
    expect(await passwordMatches('open sesame', hash)).toBe(true);
    expect(await passwordMatches('open sesam', hash)).toBe(false);
    expect(JSON.stringify(hash)).not.toContain('sesame');
  });

  it('never gives two tables the same hash', async () => {
    const [a, b] = await Promise.all([hashPassword('same'), hashPassword('same')]);
    expect(a.hash).not.toBe(b.hash);
  });
});

describe('a table with a password', () => {
  it('lets in whoever knows it', async () => {
    const { code } = await locked();
    expect(await asksForOne(code)).toBe(true);
    expect(await answer(code, joining())).toBe('needs_password');
    expect(await answer(code, joining('open says me'))).toBe('wrong_password');
    // As typed on a phone: spaces around it don't matter.
    expect(await answer(code, joining(' open sesame '))).toBe('welcome');
  });

  it('asks watchers, and anyone who wants a seat, too', async () => {
    const { code, players, guest, host } = await locked();
    await start(players);
    const watch = { t: 'watch', v, page: 'wim-page', name: 'Wim' } as const;
    expect(await answer(code, watch)).toBe('needs_password');
    expect(await answer(code, { ...watch, password: 'open sesame' })).toBe('room');
    const welcome = guest.received.find((m) => m.t === 'welcome');
    if (welcome?.t !== 'welcome') throw new Error('the guest has a seat');
    guest.ws.close(1000);
    for (let view = await nextView(host); view.seats[1]?.connected; ) {
      view = await nextView(host);
    }
    const claim = { t: 'claim', v, page: 'tablet-page', seatId: welcome.seatId } as const;
    expect(await answer(code, claim)).toBe('needs_password');
    const tablet = await connect(code);
    tablet.send({ ...claim, password: 'open sesame' });
    for (let view = await nextView(host); view.claims.length === 0; ) {
      view = await nextView(host);
    }
  });

  it('never asks a page that got in, but missed the answer', async () => {
    const { code } = await locked();
    const first = await connect(code);
    first.send(joining('open sesame'));
    expect((await first.next()).t).toBe('welcome');
    // The same page tries again, without what it typed.
    expect(await answer(code, joining())).toBe('welcome');
  });

  it('never asks players who have a seat', async () => {
    const { code, guest } = await locked();
    const welcome = guest.received.find((m) => m.t === 'welcome');
    if (welcome?.t !== 'welcome') throw new Error('the guest has a seat');
    const { seatSecret } = welcome;
    expect(await answer(code, { t: 'rejoin', v, page: 'page-of-P0', seatSecret })).toBe(
      'welcome',
    );
  });

  it('gives no one the password or its hash', async () => {
    const { code, host, guest } = await locked();
    const { password } = (await stored(code)) ?? {};
    expect(password).toEqual({ salt: expect.any(String), hash: expect.any(String) });
    const response = await serve(`${BASE}/rooms/${code}`, {
      headers: { Origin: ORIGIN },
    });
    const said =
      JSON.stringify([host.received, guest.received]) + (await response.text());
    for (const secret of ['sesame', password?.hash ?? '-', password?.salt ?? '-']) {
      expect(said).not.toContain(secret);
    }
    expect(JSON.stringify(await stored(code))).not.toContain('sesame');
  });
});

describe('the host’s password', () => {
  it('can change, and can go', async () => {
    const { code, host, guest } = await locked();
    host.send({ t: 'password', password: 'new one' });
    await nextView(host);
    expect(await answer(code, joining('open sesame'))).toBe('wrong_password');
    host.send({ t: 'password', password: null });
    while ((await nextView(host)).password) {}
    expect(await asksForOne(code)).toBe(false);
    expect(await answer(code, joining())).toBe('welcome');
    guest.send({ t: 'password', password: 'mine now' });
    for (;;) {
      const msg = await guest.next();
      if (msg.t !== 'error') continue;
      expect(msg).toMatchObject({ code: 'not_host', of: 'password' });
      break;
    }
  });

  it('keeps the last word when set and turned off at once', async () => {
    const { code, players } = await table(0);
    const [host] = players as [Client];
    host.send({ t: 'password', password: 'too slow' });
    host.send({ t: 'password', password: null });
    await nextView(host);
    expect((await nextView(host)).password).toBe(false);
    expect((await stored(code))?.password).toBeNull();
  });

  it('can be there from the start', async () => {
    const created = await createRoom({
      gameId: 'sandbox',
      hostName: 'Host',
      password: 'open sesame',
    });
    const { code } = (await created.json()) as { code: string };
    expect(await answer(code, joining())).toBe('needs_password');
    expect(await answer(code, joining('open sesame'))).toBe('welcome');
    const short = { gameId: 'sandbox', hostName: 'Host', password: 'abc' };
    expect((await createRoom(short)).status).toBe(400);
  });
});

describe('guessing', () => {
  it('ends after ten wrong tries, for ten minutes, also through a sleep', async () => {
    const { code } = await locked();
    for (let i = 0; i < 10; i++) {
      expect(await answer(code, joining(`guess ${i}`))).toBe('wrong_password');
    }
    await evictDurableObject(stub(code));
    expect(await answer(code, joining('open sesame'))).toBe('too_many_guesses');
    // Not sending one isn't a guess.
    expect(await answer(code, joining())).toBe('needs_password');
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 10 * 60_000 });
    expect(await answer(code, joining('open sesame'))).toBe('welcome');
  });

  it('isn’t forgotten because someone tried to change the password', async () => {
    const { code, guest, host } = await locked();
    for (let i = 0; i < 10; i++) await answer(code, joining(`guess ${i}`));
    const stranger = await connect(code);
    stranger.send({ t: 'password', password: 'let me in' });
    expect(await stranger.next()).toMatchObject({ t: 'error', code: 'bad_message' });
    guest.send({ t: 'password', password: null });
    for (let msg = await guest.next(); msg.t !== 'error'; ) msg = await guest.next();
    expect(await answer(code, joining('open sesame'))).toBe('too_many_guesses');
    // Nor by the host while a game runs, when it can't be changed.
    for (const player of [host, guest]) player.send({ t: 'ready', ready: true });
    host.send({ t: 'start' });
    host.send({ t: 'password', password: 'mid-game' });
    for (let msg = await host.next(); msg.t !== 'error'; ) msg = await host.next();
    expect(await answer(code, joining('open sesame'))).toBe('too_many_guesses');
  });

  it('starts over with a new password', async () => {
    const { code, host } = await locked();
    for (let i = 0; i < 10; i++) await answer(code, joining(`guess ${i}`));
    host.send({ t: 'password', password: 'new one' });
    await nextView(host);
    expect(await answer(code, joining('new one'))).toBe('welcome');
  });
});

it('seats no one whose connection closed while the password was checked', async () => {
  const { code } = await locked();
  const client = await connect(code);
  client.send(joining('open sesame'));
  client.ws.close(1000);
  // Another player's turn through the same check comes after.
  expect(await answer(code, joining('open sesame'))).toBe('welcome');
  const seats = (await stored(code))?.seats ?? [];
  expect(seats.filter((s) => s.connected && s.name.startsWith('Dana'))).toEqual([]);
});
