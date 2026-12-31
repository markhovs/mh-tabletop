import type { Owl, RoomView, ServerMessage } from '@mh-tabletop/platform';
import { DEFAULT_SETTINGS, owlFor, PROTOCOL_VERSION } from '@mh-tabletop/platform';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket } from '../test/fake-socket';
import { chatMessage, roomInfo } from '../test/fixtures';
import type { RoomInfo } from './api';
import { RoomClient, type RoomClientDeps } from './client';
import { deployWatch } from './deploys';
import type { SeatStore, StoredSeat } from './seats';

const CODE = 'ABCD2345';
const SECRET = 'a'.repeat(43);

const OWL: Owl = { colour: 6, tufts: 1, eyes: 3, extra: 2 };

function memorySeats(initial: StoredSeat[] = []): SeatStore {
  const seats = new Map(initial.map((s) => [s.code, s]));
  let name: string | null = null;
  let owl: Owl | null = null;
  return {
    get: (code) => seats.get(code) ?? null,
    put: (seat) => void seats.set(seat.code, seat),
    forget: (code) => void seats.delete(code),
    all: () => [...seats.values()],
    lastName: () => name,
    setLastName: (n) => {
      name = n;
    },
    lastOwl: () => owl,
    setLastOwl: (o) => {
      owl = o;
    },
  };
}

const stored: StoredSeat = {
  code: CODE,
  gameId: 'sandbox',
  seatId: 'seat_me',
  seatSecret: SECRET,
  name: 'Ana',
  savedAt: 1,
};

const view = (
  phase: RoomView<unknown>['phase'] = 'lobby',
  deadline: number | null = null,
) =>
  ({
    code: CODE,
    gameId: 'sandbox',
    phase,
    you: 'seat_me',
    hostSeatId: 'seat_me',
    seats: [
      {
        id: 'seat_me',
        name: 'Ana',
        owl: OWL,
        connected: true,
        ready: false,
        open: false,
      },
    ],
    settings: { ...DEFAULT_SETTINGS, turnTimerSec: 30 },
    turn:
      deadline === null ? null : { activeSeatIds: ['seat_me'], deadline, seconds: 30 },
    game: null,
    result: null,
    scores: [],
    gameNumber: 1,
    endedBy: null,
    claims: [],
    moves: [],
    watcher: null,
    watchers: [],
    password: false,
    players: [],
  }) satisfies RoomView<unknown>;

const room = (
  now: number,
  phase?: RoomView<unknown>['phase'],
  deadline?: number | null,
) => ({ t: 'room', view: view(phase, deadline ?? null), now }) satisfies ServerMessage;

function setup(
  opts: {
    seat?: boolean;
    info?: RoomInfo | null | 'error';
    online?: () => boolean;
    random?: () => number;
    fresh?: boolean;
    chatSeen?: number;
    setTimeout?: RoomClientDeps['setTimeout'];
  } = {},
) {
  const seats = memorySeats(opts.seat === false ? [] : [stored]);
  const updated = vi.fn();
  let seen = opts.chatSeen ?? null;
  let wake: () => void = () => {};
  let offline: () => void = () => {};
  const info = vi.fn(async (): Promise<RoomInfo | null> => {
    if (opts.info === 'error') throw new Error('offline');
    return opts.info === undefined ? roomInfo() : opts.info;
  });
  const deps: RoomClientDeps = {
    socketUrl: `wss://rooms.test/rooms/${CODE}/ws`,
    seats,
    info,
    end: async () => null,
    WebSocket: FakeSocket as unknown as typeof WebSocket,
    now: () => Date.now(),
    steady: () => performance.now(),
    random: opts.random ?? (() => 0.5),
    page: { id: 'test-page', fresh: opts.fresh ?? false },
    chatSeen: {
      get: () => seen,
      set: (at) => {
        seen = at;
      },
    },
    setTimeout: opts.setTimeout ?? ((fn, ms) => setTimeout(fn, ms)),
    clearTimeout: (id) => clearTimeout(id),
    deploys: deployWatch(),
    updated,
    online: opts.online ?? (() => true),
    onOffline: (listener) => {
      offline = listener;
      return () => {
        offline = () => {};
      };
    },
    onWake: (listener) => {
      wake = listener;
      return () => {
        wake = () => {};
      };
    },
  };
  const client = new RoomClient(CODE, deps);
  return { client, seats, info, updated, wake: () => wake(), offline: () => offline() };
}

/** Connects, opens, and receives the room's view: ready to play. */
function seated(client: RoomClient, phase: RoomView<unknown>['phase'] = 'playing') {
  client.connect();
  FakeSocket.last.open();
  FakeSocket.last.receive(room(Date.now(), phase));
}

/** Lets pending promise callbacks (such as `info`) run. */
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  FakeSocket.reset();
  vi.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => vi.useRealTimers());

describe('asking for a seat back', () => {
  const ana = { id: 'seat_me', name: 'Ana', owl: owlFor('seat_me'), open: false };
  const claim = {
    t: 'claim',
    v: PROTOCOL_VERSION,
    page: 'test-page',
    seatId: 'seat_me',
  };

  it('asks, waits, and keeps the seat once it is let in', () => {
    const { client, seats } = setup({ seat: false });
    client.claim(ana);
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([claim]);
    expect(client.getSnapshot().claiming).toEqual(ana);
    // Someone may take their time to answer: the connection stays up meanwhile.
    vi.advanceTimersByTime(40_000);
    expect(FakeSocket.last.sent).toContain('ping');

    FakeSocket.last.receive({ t: 'welcome', seatId: 'seat_me', seatSecret: SECRET });
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    expect(client.getSnapshot()).toMatchObject({ claiming: null, synced: true });
    expect(seats.get(CODE)).toMatchObject({ seatSecret: SECRET, name: 'Ana' });
  });

  it('says so when the table says no, and can ask again', () => {
    const { client } = setup({ seat: false });
    client.claim(ana);
    FakeSocket.last.open();
    const first = FakeSocket.last;
    first.receive({
      t: 'error',
      code: 'not_admitted',
      message: 'The table said not now.',
      of: 'claim',
    });
    expect(client.getSnapshot()).toMatchObject({
      status: { kind: 'idle' },
      claiming: null,
      refusal: { code: 'not_admitted', message: 'The table said not now.' },
    });
    expect(first.readyState).toBe(FakeSocket.CLOSED);
    client.claim(ana);
    expect(client.getSnapshot().refusal).toBeNull();
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([claim]);
  });

  it('asks again by itself after a lost connection', async () => {
    const { client } = setup({ seat: false });
    client.claim(ana);
    FakeSocket.last.open();
    FakeSocket.last.drop();
    expect(client.getSnapshot().claiming).toEqual(ana);
    await vi.advanceTimersByTimeAsync(1_000);
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([claim]);
  });

  it('can be called off', async () => {
    const { client } = setup({ seat: false });
    client.claim(ana);
    FakeSocket.last.open();
    const sockets = FakeSocket.instances.length;
    client.cancelClaim();
    expect(FakeSocket.last.readyState).toBe(FakeSocket.CLOSED);
    expect(client.getSnapshot()).toMatchObject({
      status: { kind: 'idle' },
      claiming: null,
    });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances).toHaveLength(sockets);
  });
});

describe('taking a seat nobody sits in', () => {
  const empty = { id: 'seat_ben', name: 'Ben', owl: owlFor('seat_ben'), open: true };

  it('asks under the player’s own name, and keeps the seat with it', () => {
    const { client, seats } = setup({ seat: false });
    client.claim(empty, { name: 'Dana', password: 'open sesame' });
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([
      {
        t: 'claim',
        v: PROTOCOL_VERSION,
        page: 'test-page',
        seatId: 'seat_ben',
        name: 'Dana',
        password: 'open sesame',
      },
    ]);
    FakeSocket.last.receive({ t: 'welcome', seatId: 'seat_ben', seatSecret: SECRET });
    expect(seats.get(CODE)).toMatchObject({ seatId: 'seat_ben', name: 'Dana' });
    expect(seats.lastName()).toBe('Dana');
  });

  it('brings the newcomer’s owl, and remembers it once they are in', () => {
    const { client, seats } = setup({ seat: false });
    client.claim(empty, { name: 'Dana', owl: OWL });
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([
      {
        t: 'claim',
        v: PROTOCOL_VERSION,
        page: 'test-page',
        seatId: 'seat_ben',
        name: 'Dana',
        owl: OWL,
      },
    ]);
    FakeSocket.last.receive({ t: 'welcome', seatId: 'seat_ben', seatSecret: SECRET });
    expect(seats.lastOwl()).toEqual(OWL);
  });
});

describe('watching', () => {
  const watch = {
    t: 'watch',
    v: PROTOCOL_VERSION,
    page: 'test-page',
    name: 'Wim',
    password: 'open sesame',
  };
  const wim = { name: 'Wim', password: 'open sesame' };
  const view = () => room(Date.now(), 'playing');

  it('follows the table without a seat', () => {
    const { client, seats } = setup({ seat: false });
    client.watch(wim);
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([watch]);
    FakeSocket.last.receive(view());
    expect(client.getSnapshot()).toMatchObject({ watching: true, synced: true });
    expect(client.send({ t: 'chat', text: 'hi' })).toBe(true);
    expect(seats.get(CODE)).toBeNull();
    expect(seats.lastName()).toBe('Wim');
  });

  it('comes back by itself after a lost connection, password and all', async () => {
    const { client } = setup({ seat: false });
    client.watch(wim);
    FakeSocket.last.open();
    FakeSocket.last.receive(view());
    FakeSocket.last.drop();
    await vi.advanceTimersByTimeAsync(1_000);
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([watch]);
  });

  it('still wants to play the next game after a lost connection, until it says no', async () => {
    const { client } = setup({ seat: false });
    client.watch(wim);
    FakeSocket.last.open();
    FakeSocket.last.receive(view());
    const again = async () => {
      FakeSocket.last.drop();
      await vi.advanceTimersByTimeAsync(1_000);
      FakeSocket.last.open();
      const sent = FakeSocket.last.messages;
      FakeSocket.last.receive(view());
      return sent;
    };
    client.send({ t: 'next', join: true });
    expect(await again()).toEqual([{ ...watch, next: true }]);
    client.send({ t: 'next', join: false });
    expect(await again()).toEqual([watch]);
  });

  it('gets a seat as the game ends, and comes back to it', async () => {
    const { client, seats } = setup({ seat: false });
    client.watch(wim);
    FakeSocket.last.open();
    FakeSocket.last.receive(view());
    client.send({ t: 'next', join: true });
    FakeSocket.last.receive({ t: 'welcome', seatId: 'seat_me', seatSecret: SECRET });
    FakeSocket.last.receive(room(Date.now(), 'finished'));
    expect(client.getSnapshot()).toMatchObject({ watching: false, synced: true });
    expect(seats.get(CODE)).toMatchObject({ seatId: 'seat_me', name: 'Wim' });
    FakeSocket.last.drop();
    await vi.advanceTimersByTimeAsync(1_000);
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toMatchObject([{ t: 'rejoin', seatSecret: SECRET }]);
  });

  it('can turn into a seat, with the table staying in view', () => {
    const { client, seats } = setup({ seat: false });
    client.watch(wim);
    FakeSocket.last.open();
    FakeSocket.last.receive(view());
    client.connect({ name: 'Wim' });
    expect(client.getSnapshot()).toMatchObject({ watching: false });
    expect(client.getSnapshot().view).not.toBeNull();
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([{ ...watch, t: 'join' }]);
    FakeSocket.last.receive({ t: 'welcome', seatId: 'seat_me', seatSecret: SECRET });
    expect(seats.get(CODE)).toMatchObject({ name: 'Wim' });
  });

  it('goes back to the join card when the host ends it, and stays there', async () => {
    const { client } = setup({ seat: false });
    client.watch(wim);
    FakeSocket.last.open();
    FakeSocket.last.receive(view());
    const message = 'This table isn’t open for watching.';
    FakeSocket.last.receive({ t: 'error', code: 'no_watching', message, of: null });
    expect(client.getSnapshot()).toMatchObject({
      status: { kind: 'idle' },
      watching: false,
      view: null,
      refusal: { code: 'no_watching', message },
    });
    const sockets = FakeSocket.instances.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances).toHaveLength(sockets);
  });

  it('ends on leaving', () => {
    const { client } = setup({ seat: false });
    client.watch(wim);
    FakeSocket.last.open();
    FakeSocket.last.receive(view());
    client.send({ t: 'leave' });
    FakeSocket.last.close(1000);
    expect(client.getSnapshot().status).toEqual({ kind: 'closed', reason: 'left' });
  });
});

it('shows no table from before to someone whose seat is gone when they come back', async () => {
  const { client } = setup();
  seated(client);
  FakeSocket.last.drop();
  await vi.advanceTimersByTimeAsync(1_000);
  FakeSocket.last.open();
  const message = 'This device no longer has a seat here.';
  FakeSocket.last.receive({ t: 'error', code: 'bad_secret', message, of: 'rejoin' });
  expect(client.getSnapshot()).toMatchObject({
    status: { kind: 'closed', reason: 'no_seat' },
    view: null,
  });
});

it('goes on watching in one tab while another has a seat', async () => {
  const { client, seats } = setup({ seat: false, fresh: true });
  client.watch({ name: 'Wim' });
  FakeSocket.last.open();
  FakeSocket.last.receive(room(Date.now(), 'playing'));
  seats.put({
    code: CODE,
    gameId: 'sandbox',
    seatId: 'seat_me',
    seatSecret: SECRET,
    name: 'Ana',
    savedAt: 1,
  });
  FakeSocket.last.drop();
  await vi.advanceTimersByTimeAsync(1_000);
  FakeSocket.last.open();
  expect(FakeSocket.last.messages).toMatchObject([{ t: 'watch', name: 'Wim' }]);
});

describe('a table with a password', () => {
  it('stands down when it isn’t right, and tries the next one', () => {
    const { client } = setup({ seat: false });
    client.connect({ name: 'Dana', password: 'wrong one' });
    FakeSocket.last.open();
    const message = 'That isn’t the table’s password.';
    FakeSocket.last.receive({ t: 'error', code: 'wrong_password', message, of: 'join' });
    expect(client.getSnapshot()).toMatchObject({
      status: { kind: 'idle' },
      refusal: { code: 'wrong_password', message },
    });
    client.connect({ name: 'Dana' });
    FakeSocket.last.open();
    // What was wrong isn't tried again by itself.
    expect(FakeSocket.last.messages[0]).not.toHaveProperty('password');
  });
});

it('forgets a seat the host took away, and stays away', async () => {
  const { client, seats } = setup();
  seated(client);
  const message = 'The host removed you from this table.';
  FakeSocket.last.receive({ t: 'error', code: 'removed', message, of: null });
  expect(client.getSnapshot().status).toEqual({ kind: 'closed', reason: 'removed' });
  expect(seats.get(CODE)).toBeNull();
  const sockets = FakeSocket.instances.length;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(FakeSocket.instances).toHaveLength(sockets);
});

it('says why a seat can’t be resumed, such as after it moved to another device', () => {
  const { client, seats } = setup();
  client.connect();
  FakeSocket.last.open();
  const message = 'This seat is no longer on this device.';
  FakeSocket.last.receive({ t: 'error', code: 'bad_secret', message, of: 'rejoin' });
  expect(client.getSnapshot()).toMatchObject({
    status: { kind: 'closed', reason: 'no_seat' },
    refusal: { code: 'bad_secret', message },
  });
  expect(seats.get(CODE)).toBeNull();
});

describe('joining', () => {
  it('rejoins with the stored secret', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    expect(FakeSocket.last.url).toBe(`wss://rooms.test/rooms/${CODE}/ws`);
    expect(FakeSocket.last.messages).toEqual([
      { t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret: SECRET },
    ]);
    expect(client.getSnapshot().status).toEqual({ kind: 'open' });
  });

  it('joins with the owl chosen, and remembers it once in', () => {
    const { client, seats } = setup({ seat: false });
    client.connect({ name: 'Ben', owl: OWL });
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([
      { t: 'join', v: PROTOCOL_VERSION, page: 'test-page', name: 'Ben', owl: OWL },
    ]);
    expect(seats.lastOwl()).toBeNull();
    FakeSocket.last.receive({ t: 'welcome', seatId: 'seat_ben', seatSecret: SECRET });
    expect(seats.lastOwl()).toEqual(OWL);
  });

  it('joins with a name when it holds no seat, and keeps the seat it is given', () => {
    const { client, seats } = setup({ seat: false });
    expect(client.getSnapshot().status).toEqual({ kind: 'idle' });
    client.connect({ name: 'Ben' });
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([
      { t: 'join', v: PROTOCOL_VERSION, page: 'test-page', name: 'Ben' },
    ]);
    FakeSocket.last.receive({
      t: 'welcome',
      seatId: 'seat_ben',
      seatSecret: SECRET,
    });
    FakeSocket.last.receive(room(Date.now()));
    expect(seats.get(CODE)).toMatchObject({
      seatId: 'seat_ben',
      seatSecret: SECRET,
      name: 'Ben',
      gameId: 'sandbox',
    });
    expect(seats.lastName()).toBe('Ben');
  });

  it('forgets a seat the room no longer knows', () => {
    const { client, seats } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.receive({
      t: 'error',
      code: 'bad_secret',
      message: 'x',
      of: 'rejoin',
    });
    expect(seats.get(CODE)).toBeNull();
    expect(client.getSnapshot().status).toEqual({ kind: 'closed', reason: 'no_seat' });
  });

  it('goes back to the join card when the room turns a join down, without retrying', async () => {
    const { client } = setup({ seat: false });
    client.connect({ name: 'Ben' });
    const socket = FakeSocket.last;
    socket.open();
    socket.receive({
      t: 'error',
      code: 'room_full',
      message: 'This room is full.',
      of: 'join',
    });
    expect(client.getSnapshot()).toMatchObject({
      status: { kind: 'idle' },
      refusal: { code: 'room_full', message: 'This room is full.' },
    });
    expect(socket.readyState).toBe(FakeSocket.CLOSED);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances).toHaveLength(1);
    client.connect({ name: 'Ben' });
    expect(client.getSnapshot().refusal).toBeNull();
  });

  it('describes the room it belongs to', async () => {
    const { client, info } = setup({ seat: false });
    await expect(client.describe()).resolves.toMatchObject({ seats: 1, maxPlayers: 8 });
    expect(info).toHaveBeenCalledWith(CODE);
  });

  it('asks for a name instead of looping when the seat was forgotten in another tab', () => {
    const { client, seats } = setup();
    client.connect();
    seats.forget(CODE);
    FakeSocket.last.open();
    expect(client.getSnapshot().status).toEqual({ kind: 'closed', reason: 'no_seat' });
    expect(FakeSocket.last.readyState).toBe(FakeSocket.CLOSED);
  });

  it('marks the page outdated when the server speaks a newer protocol, and reloads it', () => {
    const { client, updated } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.receive({ t: 'error', code: 'version', message: 'x', of: null });
    expect(client.getSnapshot().outdated).toBe(true);
    expect(updated).toHaveBeenCalledOnce();
  });
});

describe('what arrives', () => {
  it('asks for a reload while it cannot read the table, until it can again', () => {
    const { client } = setup();
    seated(client);
    FakeSocket.last.receive(JSON.stringify({ t: 'room', view: 'nope', now: 1 }));
    expect(client.getSnapshot().outdated).toBe(true);
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    expect(client.getSnapshot().outdated).toBe(false);
  });

  it('plays on when the server adds a kind of message it does not know', () => {
    const { client } = setup();
    seated(client);
    FakeSocket.last.receive(JSON.stringify({ t: 'surprise' }));
    expect(client.getSnapshot()).toMatchObject({ outdated: false, synced: true });
  });

  it('ignores noise that is not a message at all', () => {
    const { client } = setup();
    seated(client);
    FakeSocket.last.receive('{half a mess');
    expect(client.getSnapshot()).toMatchObject({ outdated: false, synced: true });
  });
});

describe('the server clock', () => {
  it('counts down from the server clock when the local clock is 5 minutes fast', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    const serverNow = Date.now() - 5 * 60_000;
    FakeSocket.last.receive(room(serverNow, 'playing', serverNow + 24_000));
    expect(client.timeLeft(serverNow + 24_000)).toBeCloseTo(24_000, -2);
    vi.advanceTimersByTime(4_000);
    expect(client.timeLeft(serverNow + 24_000)).toBeCloseTo(20_000, -2);
  });

  it('smooths later samples and never reports negative time', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.receive(room(Date.now() + 2_000));
    expect(client.getSnapshot().clockOffset).toBe(2_000);
    FakeSocket.last.receive(room(Date.now() + 1_000));
    expect(client.getSnapshot().clockOffset).toBeCloseTo(1_800, 5);
    expect(client.timeLeft(Date.now() - 60_000)).toBe(0);
  });

  it('takes a correction of the device’s clock at once', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    const server = Date.now() + 1_000;
    FakeSocket.last.receive(room(server));
    vi.advanceTimersByTime(5_000);
    vi.setSystemTime(Date.now() - 3_000);
    FakeSocket.last.receive(room(server + 5_000));
    expect(client.getSnapshot().clockOffset).toBe(4_000);
  });

  it('recovers with the first prompt message after one that waited while the device slept', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    const offset = 1_000;
    FakeSocket.last.receive(room(Date.now() + offset));
    const sent = Date.now() + offset;
    // Asleep for 40 s: the clock on the wall moved on, the steady one stopped.
    vi.setSystemTime(Date.now() + 40_000);
    FakeSocket.last.receive(room(sent));
    FakeSocket.last.receive(room(Date.now() + offset));
    expect(client.getSnapshot().clockOffset).toBe(offset);
  });

  it('smooths a message that was only late, however late', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    const server = Date.now() + 1_000;
    FakeSocket.last.receive(room(server));
    // Sent a moment later, but three seconds on the way.
    vi.advanceTimersByTime(3_000);
    FakeSocket.last.receive(room(server));
    expect(client.getSnapshot().clockOffset).toBeCloseTo(1_000 - 0.2 * 3_000, 5);
  });
});

describe('a deploy while the page is open', () => {
  /** Drops the connection, and opens the next one to a room run by `version`. */
  async function comeBack(version: string) {
    FakeSocket.last.drop();
    // Longer than any wait before the next attempt.
    await vi.advanceTimersByTimeAsync(15_000);
    FakeSocket.last.open();
    FakeSocket.last.receive({ t: 'hello', version });
  }

  it('reloads when a connection reaches a newer deploy, and never shows it the new table', async () => {
    const { client, updated } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.receive({ t: 'hello', version: 'first' });
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    expect(client.getSnapshot()).toMatchObject({ outdated: false, synced: true });

    await comeBack('second');
    expect(client.getSnapshot().outdated).toBe(true);
    expect(updated).toHaveBeenCalledOnce();
    // The new server's table is not for this page's code.
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    expect(client.getSnapshot().outdated).toBe(true);
  });

  it('plays on when it reaches the same deploy again', async () => {
    const { client, updated } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.receive({ t: 'hello', version: 'first' });
    await comeBack('first');
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    expect(client.getSnapshot()).toMatchObject({ outdated: false, synced: true });
    expect(updated).not.toHaveBeenCalled();
  });
});

describe('reconnecting', () => {
  it('reconnects with growing, jittered delays and rejoins', async () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.drop();
    expect(client.getSnapshot().status).toEqual({ kind: 'reconnecting', attempt: 1 });
    expect(client.getSnapshot().disconnectedSince).toBe(Date.now());
    await vi.advanceTimersByTimeAsync(499);
    expect(FakeSocket.instances).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeSocket.instances).toHaveLength(2);
    // A second failure before opening waits twice as long.
    FakeSocket.last.drop();
    await settle();
    await vi.advanceTimersByTimeAsync(999);
    expect(FakeSocket.instances).toHaveLength(2);
    await vi.advanceTimersByTimeAsync(1);
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([
      { t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret: SECRET },
    ]);
    expect(client.getSnapshot().disconnectedSince).toBeNull();
  });

  it('caps the delay at 15 seconds', async () => {
    const { client } = setup();
    client.connect();
    for (let i = 0; i < 8; i++) {
      FakeSocket.last.drop();
      await settle();
      await vi.advanceTimersByTimeAsync(15_000);
    }
    const count = FakeSocket.instances.length;
    FakeSocket.last.drop();
    await settle();
    await vi.advanceTimersByTimeAsync(14_999);
    expect(FakeSocket.instances).toHaveLength(count);
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeSocket.instances).toHaveLength(count + 1);
    expect(client.getSnapshot().status.kind).toBe('connecting');
  });

  it('reconnects immediately when the page becomes visible', () => {
    const { client, wake } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.drop();
    wake();
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it('a healthy socket survives a wake', () => {
    const { client, wake } = setup();
    client.connect();
    FakeSocket.last.open();
    vi.advanceTimersByTime(25_000);
    wake();
    expect(FakeSocket.last.sent.at(-1)).toBe('ping');
    vi.advanceTimersByTime(1_000);
    FakeSocket.last.receive('pong');
    vi.advanceTimersByTime(5_000);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(client.getSnapshot().status.kind).toBe('open');
  });

  it('a silent socket is replaced 3 s after a wake', () => {
    const { client, wake } = setup();
    client.connect();
    FakeSocket.last.open();
    const quiet = FakeSocket.last;
    vi.advanceTimersByTime(1_000);
    wake();
    vi.advanceTimersByTime(2_999);
    expect(quiet.readyState).toBe(FakeSocket.OPEN);
    vi.advanceTimersByTime(1);
    expect(quiet.readyState).toBe(FakeSocket.CLOSED);
    expect(client.getSnapshot().status.kind).toBe('reconnecting');
  });

  it('gives up on a socket that never opens within 10 s', async () => {
    const { client } = setup();
    client.connect();
    const stuck = FakeSocket.last;
    await vi.advanceTimersByTimeAsync(9_999);
    expect(client.getSnapshot().status.kind).toBe('connecting');
    await vi.advanceTimersByTimeAsync(1);
    expect(stuck.readyState).toBe(FakeSocket.CLOSED);
    expect(client.getSnapshot().status).toEqual({ kind: 'reconnecting', attempt: 1 });
    await vi.advanceTimersByTimeAsync(600);
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it('waking restarts a socket stuck connecting', () => {
    const { client, wake } = setup();
    client.connect();
    const stuck = FakeSocket.last;
    // The device slept: the clock moved on, but no timer ran.
    vi.setSystemTime(Date.now() + 11_000);
    wake();
    expect(stuck.readyState).toBe(FakeSocket.CLOSED);
    expect(FakeSocket.instances).toHaveLength(2);
    expect(client.getSnapshot().status.kind).toBe('connecting');
  });

  it('treats the device going offline as a lost connection, without waiting for the socket', () => {
    const { client, offline } = setup();
    client.connect();
    const socket = FakeSocket.last;
    socket.open();
    offline();
    expect(socket.readyState).toBe(FakeSocket.CLOSED);
    expect(client.getSnapshot()).toMatchObject({
      status: { kind: 'reconnecting', attempt: 1 },
      disconnectedSince: Date.now(),
    });
  });

  it('retries every 15 s even when the browser insists it is offline', async () => {
    let online = true;
    const { client, offline, wake } = setup({ online: () => online });
    client.connect();
    FakeSocket.last.open();
    online = false;
    offline();
    await vi.advanceTimersByTimeAsync(14_999);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(client.getSnapshot().status).toEqual({ kind: 'reconnecting', attempt: 1 });
    await vi.advanceTimersByTimeAsync(1);
    expect(FakeSocket.instances).toHaveLength(2);
    FakeSocket.last.drop();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(FakeSocket.instances).toHaveLength(3);
    // The network coming back still reconnects at once.
    FakeSocket.last.drop();
    online = true;
    wake();
    expect(FakeSocket.instances).toHaveLength(4);
  });

  it('reconnects at once after a 4001', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.drop(4001);
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it('does not reconnect after 4000, until asked to take the seat back', async () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.drop(4000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(client.getSnapshot().status).toEqual({ kind: 'closed', reason: 'elsewhere' });
    client.takeBack();
    expect(FakeSocket.instances).toHaveLength(2);
  });

  it('a tab new to the table takes its seat over until it is welcomed', async () => {
    const { client } = setup({ fresh: true });
    client.connect();
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([
      {
        t: 'rejoin',
        v: PROTOCOL_VERSION,
        page: 'test-page',
        seatSecret: SECRET,
        takeover: true,
      },
    ]);
    // The answer was lost: still taking over.
    FakeSocket.last.drop();
    await vi.advanceTimersByTimeAsync(500);
    FakeSocket.last.open();
    expect(FakeSocket.last.messages[0]).toMatchObject({ takeover: true });
    FakeSocket.last.receive({ t: 'welcome', seatId: 'seat_me', seatSecret: SECRET });
    // Welcomed: from now on it only comes back to its own seat.
    FakeSocket.last.drop();
    await vi.advanceTimersByTimeAsync(500);
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([
      { t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret: SECRET },
    ]);
  });

  it('a tab that held the seat before comes back without taking over', () => {
    const { client } = setup({ fresh: false });
    client.connect();
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([
      { t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret: SECRET },
    ]);
  });

  it('Use it here takes the seat over', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.receive({ t: 'welcome', seatId: 'seat_me', seatSecret: SECRET });
    FakeSocket.last.drop(4000);
    client.takeBack();
    FakeSocket.last.open();
    expect(FakeSocket.last.messages).toEqual([
      {
        t: 'rejoin',
        v: PROTOCOL_VERSION,
        page: 'test-page',
        seatSecret: SECRET,
        takeover: true,
      },
    ]);
  });

  it('replaced closes as opened elsewhere without reconnecting', async () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.receive({
      t: 'error',
      code: 'replaced',
      message: 'This seat is open somewhere else.',
      of: 'rejoin',
    });
    expect(client.getSnapshot().status).toEqual({ kind: 'closed', reason: 'elsewhere' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it('forgets a seat whose room is gone', async () => {
    const { client, seats, info } = setup({ info: null });
    client.connect();
    FakeSocket.last.drop();
    await settle();
    expect(info).toHaveBeenCalledWith(CODE);
    expect(seats.get(CODE)).toBeNull();
    expect(client.getSnapshot().status).toEqual({ kind: 'closed', reason: 'gone' });
  });

  it('schedules one reconnect even when two room checks finish together', async () => {
    // The first check draws the longest jitter, so its timer would fire last.
    const jitter = [1, 0];
    const { client, wake } = setup({ random: () => jitter.shift() ?? 0.5 });
    client.connect();
    FakeSocket.last.drop();
    wake();
    FakeSocket.last.drop();
    await settle();
    // The short timer (800 ms) fires; the long one (1200 ms) must not follow it.
    await vi.advanceTimersByTimeAsync(900);
    const opened = FakeSocket.instances.length;
    FakeSocket.last.open();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(FakeSocket.instances).toHaveLength(opened);
    expect(client.getSnapshot().status).toEqual({ kind: 'open' });
  });

  it('keeps trying when it cannot tell whether the room exists', async () => {
    const { client, seats } = setup({ info: 'error' });
    client.connect();
    FakeSocket.last.drop();
    await settle();
    expect(seats.get(CODE)).not.toBeNull();
    expect(client.getSnapshot().status.kind).toBe('reconnecting');
  });
});

describe('keepalive', () => {
  it('pings every 20 seconds while open', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    vi.advanceTimersByTime(20_000);
    FakeSocket.last.receive('pong');
    vi.advanceTimersByTime(20_000);
    expect(FakeSocket.last.sent.filter((s) => s === 'ping')).toHaveLength(2);
  });

  it('treats 45 s of silence as a dead socket', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    vi.advanceTimersByTime(44_000);
    expect(FakeSocket.instances).toHaveLength(1);
    vi.advanceTimersByTime(6_000);
    expect(FakeSocket.instances[0]?.readyState).toBe(FakeSocket.CLOSED);
    expect(client.getSnapshot().status.kind).not.toBe('open');
  });
});

describe('a page in the background', () => {
  /** A hidden page's timers only ring as a new minute begins. */
  const lazy: RoomClientDeps['setTimeout'] = (fn, ms) => {
    const due = Date.now() + ms;
    return setTimeout(fn, Math.ceil(due / 60_000) * 60_000 - Date.now());
  };

  it('keeps a connection that answers', () => {
    const { client } = setup({ setTimeout: lazy });
    client.connect();
    const socket = FakeSocket.last;
    socket.open();
    let answered = 0;
    for (let second = 0; second < 600; second++) {
      vi.advanceTimersByTime(1_000);
      const pings = socket.sent.filter((s) => s === 'ping').length;
      if (pings > answered) {
        answered = pings;
        socket.receive('pong');
      }
    }
    expect(answered).toBeGreaterThan(0);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(client.getSnapshot().status.kind).toBe('open');
  });

  it('still gives up on one that does not', () => {
    const { client } = setup({ setTimeout: lazy });
    client.connect();
    const socket = FakeSocket.last;
    socket.open();
    vi.advanceTimersByTime(180_000);
    expect(socket.readyState).toBe(FakeSocket.CLOSED);
  });
});

describe('acting', () => {
  it('holds the intent as pending until the next view', () => {
    const { client } = setup();
    seated(client);
    expect(client.act({ type: 'pass' })).toBe(true);
    expect(client.getSnapshot().pending).toEqual({ type: 'pass' });
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    expect(client.getSnapshot().pending).toBeNull();
  });

  it('ignores a second act while one is pending', () => {
    const { client } = setup();
    seated(client);
    client.act({ type: 'pass' });
    expect(client.act({ type: 'pass' })).toBe(false);
    expect(FakeSocket.last.messages.filter((m) => m.t === 'intent')).toHaveLength(1);
  });

  it('clears pending and shows the refusal when the server says no', () => {
    const { client } = setup();
    seated(client);
    client.act({ type: 'pass' });
    FakeSocket.last.receive({
      t: 'error',
      code: 'not_your_turn',
      message: 'It is not your turn.',
      of: 'intent',
    });
    expect(client.getSnapshot().pending).toBeNull();
    expect(client.getSnapshot().refusal).toEqual({
      code: 'not_your_turn',
      message: 'It is not your turn.',
      of: 'intent',
    });
  });

  it('looks at the table again before a move without an answer can be repeated', async () => {
    const { client } = setup();
    seated(client);
    client.act({ type: 'pass' });
    vi.advanceTimersByTime(9_999);
    expect(client.getSnapshot().pending).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(client.getSnapshot().pending).toBeNull();
    expect(client.getSnapshot().refusal?.code).toBe('no_answer');
    // The move may have arrived after all: nothing more goes out on a guess.
    expect(client.act({ type: 'pass' })).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    FakeSocket.last.open();
    expect(client.act({ type: 'pass' })).toBe(false);
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    expect(client.act({ type: 'pass' })).toBe(true);
  });

  it('times each move by itself', () => {
    const { client } = setup();
    seated(client);
    client.act({ type: 'pass' });
    vi.advanceTimersByTime(8_000);
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    client.act({ type: 'pass' });
    vi.advanceTimersByTime(5_000);
    expect(client.getSnapshot().pending).toEqual({ type: 'pass' });
  });

  it('gives up on a Start the server never answers', () => {
    const { client } = setup();
    seated(client, 'lobby');
    client.send({ t: 'start' });
    vi.advanceTimersByTime(10_000);
    expect(client.getSnapshot().waiting).toBeNull();
    expect(client.getSnapshot().status.kind).toBe('reconnecting');
  });

  it('takes no move after a reconnect until the room’s current view arrives', () => {
    const { client } = setup();
    seated(client);
    FakeSocket.last.drop();
    vi.advanceTimersByTime(1_000);
    FakeSocket.last.open();
    expect(client.getSnapshot().synced).toBe(false);
    expect(client.act({ type: 'pass' })).toBe(false);
    expect(client.send({ t: 'ready', ready: true })).toBe(false);
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    expect(client.getSnapshot().synced).toBe(true);
    expect(client.act({ type: 'pass' })).toBe(true);
  });

  it('sends Start and Rematch once until the room answers', () => {
    const { client } = setup();
    seated(client, 'lobby');
    expect(client.send({ t: 'start' })).toBe(true);
    expect(client.send({ t: 'start' })).toBe(false);
    expect(client.getSnapshot().waiting).toBe('start');
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    expect(client.getSnapshot().waiting).toBeNull();
    expect(FakeSocket.last.messages.filter((m) => m.t === 'start')).toHaveLength(1);
    FakeSocket.last.receive(room(Date.now(), 'finished'));
    client.send({ t: 'rematch' });
    FakeSocket.last.receive({
      t: 'error',
      code: 'not_host',
      message: 'Only the host can do that.',
      of: 'rematch',
    });
    expect(client.getSnapshot().waiting).toBeNull();
  });

  it('a chat rate limit leaves a pending move pending', () => {
    const { client } = setup();
    seated(client);
    client.act({ type: 'pass' });
    FakeSocket.last.receive({
      t: 'error',
      code: 'rate_limited',
      message: 'Slow down a little.',
      of: 'chat',
    });
    expect(client.getSnapshot().pending).toEqual({ type: 'pass' });
    expect(client.getSnapshot().refusal).toEqual({
      code: 'rate_limited',
      message: 'Slow down a little.',
      of: 'chat',
    });
  });

  it('lets a new view replace an old refusal', () => {
    const { client } = setup();
    seated(client);
    client.act({ type: 'pass' });
    FakeSocket.last.receive({
      t: 'error',
      code: 'illegal',
      message: 'That move is not allowed.',
      of: 'intent',
    });
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    expect(client.getSnapshot().refusal).toBeNull();
  });

  it('sends nothing while reconnecting', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.drop();
    expect(client.act({ type: 'pass' })).toBe(false);
    expect(client.send({ t: 'ready', ready: true })).toBe(false);
  });
});

describe('chat', () => {
  it('tells messages apart even when they were sent in the same millisecond', () => {
    const { client } = setup();
    seated(client);
    for (const text of ['one', 'two', 'two']) {
      FakeSocket.last.receive(chatMessage({ text, at: 5 }));
    }
    expect(new Set(client.getSnapshot().chat.map((entry) => entry.id)).size).toBe(3);
  });

  it('shows what was said before, and nothing twice after a lost connection', () => {
    const { client } = setup();
    seated(client);
    const line = ({ t: _, ...rest }: ReturnType<typeof chatMessage>) => rest;
    const [one, two, three] = [chatMessage(), chatMessage(), chatMessage()];
    FakeSocket.last.receive({ t: 'chat_log', lines: [line(one)] });
    FakeSocket.last.receive(two);
    FakeSocket.last.receive({
      t: 'chat_log',
      lines: [line(one), line(two), line(three)],
    });
    expect(client.getSnapshot().chat).toEqual([line(one), line(two), line(three)]);
  });

  const lineAt = (at: number) => {
    const { t: _, ...line } = chatMessage({ at });
    return line;
  };

  it('counts the talk from before this page came as read', () => {
    const { client } = setup();
    seated(client);
    FakeSocket.last.receive({ t: 'chat_log', lines: [lineAt(5), lineAt(9)] });
    expect(client.getSnapshot().chatSeenAt).toBe(9);
    FakeSocket.last.receive(chatMessage({ at: 12 }));
    expect(client.getSnapshot().chatSeenAt).toBe(9);
    client.readChat();
    expect(client.getSnapshot().chatSeenAt).toBe(12);
  });

  it('knows after a reload what this page had read', () => {
    const { client } = setup({ chatSeen: 5 });
    seated(client);
    FakeSocket.last.receive({ t: 'chat_log', lines: [lineAt(5), lineAt(9)] });
    expect(client.getSnapshot().chatSeenAt).toBe(5);
  });

  it('remembers what nobody has read yet', () => {
    const { client } = setup();
    seated(client);
    FakeSocket.last.receive(chatMessage({ at: 7 }));
    // The same page after a reload, say: it gets the line again, still unread.
    FakeSocket.last.receive({ t: 'chat_log', lines: [lineAt(7)] });
    expect(client.getSnapshot().chatSeenAt).toBe(0);
  });

  it('keeps the newest 100 messages', () => {
    const { client } = setup();
    client.connect();
    FakeSocket.last.open();
    for (let i = 0; i < 105; i++) {
      FakeSocket.last.receive(chatMessage({ text: `m${i}` }));
    }
    const chat = client.getSnapshot().chat;
    expect(chat).toHaveLength(100);
    expect(chat[0]?.text).toBe('m5');
    expect(chat.at(-1)?.text).toBe('m104');
  });
});

describe('signals', () => {
  it('go out only while connected, and hold nothing up', () => {
    const { client } = setup();
    expect(client.signals.send({ wave: 1 })).toBe(false);
    seated(client);
    expect(client.signals.send({ wave: 1 })).toBe(true);
    expect(FakeSocket.last.messages.at(-1)).toEqual({ t: 'signal', signal: { wave: 1 } });
    expect(client.getSnapshot().pending).toBeNull();
  });

  it('reach whoever follows them, for as long as they do', () => {
    const { client } = setup();
    seated(client);
    const before = client.getSnapshot();
    const heard = vi.fn();
    const leave = client.signals.follow(heard);
    const wave = { t: 'signal', from: 'seat_ben', signal: { wave: 2 } } as const;
    FakeSocket.last.receive(wave);
    leave();
    FakeSocket.last.receive(wave);
    expect(heard.mock.calls).toEqual([['seat_ben', { wave: 2 }]]);
    expect(client.getSnapshot()).toBe(before);
  });
});

describe('leaving', () => {
  it('forgets the seat when leaving the lobby', () => {
    const { client, seats } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.receive(room(Date.now(), 'lobby'));
    client.send({ t: 'leave' });
    FakeSocket.last.close(1000, 'Left.');
    expect(seats.get(CODE)).toBeNull();
    expect(client.getSnapshot().status).toEqual({ kind: 'closed', reason: 'left' });
  });

  it('stays when the room refuses it, also when the connection is lost later', () => {
    const { client, seats } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.receive(room(Date.now(), 'lobby'));
    client.send({ t: 'leave' });
    FakeSocket.last.receive({
      t: 'error',
      code: 'rate_limited',
      message: 'Slow down a little.',
      of: 'leave',
    });
    FakeSocket.last.close(1006, '');
    expect(client.getSnapshot().status.kind).toBe('reconnecting');
    expect(seats.get(CODE)).not.toBeNull();
  });

  it('keeps the seat when leaving mid-game, so the player can come back', () => {
    const { client, seats } = setup();
    client.connect();
    FakeSocket.last.open();
    FakeSocket.last.receive(room(Date.now(), 'playing'));
    client.send({ t: 'leave' });
    FakeSocket.last.close(1000, 'Left.');
    expect(seats.get(CODE)).not.toBeNull();
    expect(client.getSnapshot().status).toEqual({ kind: 'closed', reason: 'left' });
  });
});

describe('watching where another tab of this browser plays', () => {
  const watching = () => {
    const made = setup();
    made.client.watch({ name: 'Ana' });
    FakeSocket.last.open();
    FakeSocket.last.receive(room(Date.now(), 'lobby'));
    return made;
  };

  it('leaves the seat to that tab when it stops watching', () => {
    const { client, seats } = watching();
    client.send({ t: 'leave' });
    FakeSocket.last.close(1000, 'Left.');
    expect(client.getSnapshot().status).toEqual({ kind: 'closed', reason: 'left' });
    expect(seats.get(CODE)).toEqual(stored);
  });

  it.each(['removed', 'bad_secret'] as const)('leaves it when told %s', (code) => {
    const { seats } = watching();
    FakeSocket.last.receive({ t: 'error', code, message: 'No.', of: null });
    expect(seats.get(CODE)).toEqual(stored);
  });
});

describe('subscribing', () => {
  it('notifies listeners with a new snapshot object on every change', () => {
    const { client } = setup();
    const seen: unknown[] = [];
    const stop = client.subscribe(() => seen.push(client.getSnapshot()));
    client.connect();
    FakeSocket.last.open();
    expect(seen.length).toBeGreaterThanOrEqual(2);
    expect(new Set(seen).size).toBe(seen.length);
    stop();
    client.dispose();
    expect(FakeSocket.last.readyState).toBe(FakeSocket.CLOSED);
  });
});
