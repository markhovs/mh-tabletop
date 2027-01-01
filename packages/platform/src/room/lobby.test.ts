import { describe, expect, it } from 'vitest';

import type { GameOptions } from '../options';
import type { ServerMessage } from '../protocol';
import { DEFAULT_SETTINGS, PROTOCOL_VERSION } from '../protocol';
import { createRng } from '../rng';
import { counterGame } from '../testing/counter-game';
import { assertNoLeaks } from '../testing/leaks';
import { createRoom, reduceRoom } from './core';
import type { Outgoing, RoomCtx, RoomMessage, RoomState } from './types';

/** The counter game with something to choose. */
const withRounds = {
  ...counterGame,
  options: [
    {
      key: 'rounds',
      label: 'Rounds',
      kind: 'choice',
      choices: [
        { value: 1, label: '1' },
        { value: 3, label: '3' },
      ],
      default: 3,
    },
  ],
} as const;

const ctx = (now = 1_000): RoomCtx => ({
  now,
  game: counterGame,
  rng: createRng('lobby'),
});

/** Every message the room sent during a test, checked for secrets at the end. */
const sent: Outgoing[] = [];

function send(
  state: RoomState,
  conn: string,
  seatId: string | null,
  msg: RoomMessage,
  now = 1_000,
) {
  const result = reduceRoom(state, { kind: 'msg', conn, seatId, msg }, ctx(now));
  sent.push(...result.out);
  return result;
}

function errorOf(out: Outgoing[]) {
  const error = out.find((o) => o.msg.t === 'error')?.msg;
  return error?.t === 'error' ? error.code : undefined;
}

/** A room whose host is connected, plus `others` joined players. */
function room(others: number, settings = DEFAULT_SETTINGS) {
  const created = createRoom({
    code: 'ABCD2345',
    gameId: 'counter',
    hostName: 'Host',
    settings,
    now: 0,
  });
  let state = send(created.state, 'c0', null, {
    t: 'rejoin',
    v: PROTOCOL_VERSION,
    page: 'page-c0',
    seatSecret: created.hostSeat.secret,
  }).state;
  const seatIds = [created.hostSeat.id];
  for (let i = 1; i <= others; i++) {
    const joined = send(state, `c${i}`, null, {
      t: 'join',
      v: PROTOCOL_VERSION,
      page: `page-c${i}`,
      name: `P${i}`,
    });
    state = joined.state;
    seatIds.push(joined.bind?.seatId ?? '');
  }
  return { state, seatIds };
}

function readyAll(state: RoomState, seatIds: string[], game = ctx().game) {
  return seatIds.reduce(
    (s, seatId, i) =>
      reduceRoom(
        s,
        { kind: 'msg', conn: `c${i}`, seatId, msg: { t: 'ready', ready: true } },
        { ...ctx(), game },
      ).state,
    state,
  );
}

describe('joining', () => {
  it('welcomes a new seat and binds the connection to it', () => {
    const { state } = room(0);
    const joined = send(state, 'c9', null, {
      t: 'join',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      name: 'Ana',
    });
    const seat = joined.state.seats.at(-1);
    expect(joined.bind).toEqual({ conn: 'c9', seatId: seat?.id });
    expect(joined.out[0]).toEqual({
      to: { conn: 'c9' },
      msg: { t: 'welcome', seatId: seat?.id, seatSecret: seat?.secret },
    });
  });

  it('fills to the game’s maximum and refuses the next player', () => {
    const { state } = room(3);
    expect(state.seats).toHaveLength(4);
    expect(
      errorOf(
        send(state, 'c9', null, {
          t: 'join',
          v: PROTOCOL_VERSION,
          page: 'test-page',
          name: 'Late',
        }).out,
      ),
    ).toBe('room_full');
  });

  it('numbers a repeated name', () => {
    const { state } = room(1);
    const twice = send(state, 'c9', null, {
      t: 'join',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      name: 'P1',
    });
    expect(twice.state.seats.at(-1)?.name).toBe('P1 2');
  });

  it('is closed once the game has started', () => {
    const { state, seatIds } = room(1);
    const started = send(readyAll(state, seatIds), 'c0', seatIds[0] ?? '', {
      t: 'start',
    }).state;
    expect(
      errorOf(
        send(started, 'c9', null, {
          t: 'join',
          v: PROTOCOL_VERSION,
          page: 'test-page',
          name: 'Late',
        }).out,
      ),
    ).toBe('already_started');
  });
});

describe('joining again after the answer got lost', () => {
  const again = (state: RoomState, conn: string, page = 'page-c1') =>
    send(state, conn, null, { t: 'join', v: PROTOCOL_VERSION, page, name: 'P1' });

  it('gives a page the seat it has already, not a second one', () => {
    const { state, seatIds } = room(1);
    const back = again(state, 'c7');
    expect(back.state.seats.map((s) => s.name)).toEqual(['Host', 'P1']);
    expect(back.bind).toEqual({ conn: 'c7', seatId: seatIds[1] });
    expect(back.drop).toEqual(['c1']);
    expect(back.out[0]?.msg).toMatchObject({ t: 'welcome', seatId: seatIds[1] });
  });

  it('does so at a full table, and once the game has started', () => {
    const full = room(3);
    expect(again(full.state, 'c7').bind?.seatId).toBe(full.seatIds[1]);
    const { state, seatIds } = room(1);
    const started = send(readyAll(state, seatIds), 'c0', seatIds[0] ?? '', {
      t: 'start',
    }).state;
    expect(again(started, 'c7').bind?.seatId).toBe(seatIds[1]);
    expect(errorOf(again(started, 'c8', 'page-new').out)).toBe('already_started');
  });
});

describe('rejoining', () => {
  it('reconnects the same seat with its secret', () => {
    const { state, seatIds } = room(1);
    const away = reduceRoom(
      state,
      { kind: 'disconnect', seatId: seatIds[1] ?? '', conn: 'c1' },
      ctx(),
    ).state;
    expect(away.seats[1]?.connected).toBe(false);
    const secret = away.seats[1]?.secret ?? '';
    const back = send(away, 'c7', null, {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      seatSecret: secret,
    });
    expect(back.bind).toEqual({ conn: 'c7', seatId: seatIds[1] });
    expect(back.state.seats[1]?.connected).toBe(true);
  });

  it('refuses an unknown secret without touching any seat', () => {
    const { state } = room(1);
    const bad = send(state, 'c7', null, {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      seatSecret: 'Z'.repeat(43),
    });
    expect(errorOf(bad.out)).toBe('bad_secret');
    expect(bad.bind).toBeUndefined();
    expect(bad.state.seats).toEqual(state.seats);
  });

  it('refuses a seated connection claiming another seat', () => {
    const { state, seatIds } = room(1);
    const other = state.seats[0]?.secret ?? '';
    const grab = send(state, 'c1', seatIds[1] ?? '', {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      seatSecret: other,
    });
    expect(errorOf(grab.out)).toBe('bad_secret');
    expect(grab.bind).toBeUndefined();
  });
});

describe('refusals', () => {
  const ofOf = (out: Outgoing[]) => {
    const msg = out.find((o) => o.msg.t === 'error')?.msg;
    return msg?.t === 'error' ? msg.of : undefined;
  };

  it('every refusal names the message it refused', () => {
    const { state, seatIds } = room(1);
    const guest = seatIds[1] ?? '';
    const cases: Array<[string | null, RoomMessage]> = [
      [
        null,
        {
          t: 'rejoin',
          v: PROTOCOL_VERSION,
          page: 'test-page',
          seatSecret: 'Z'.repeat(43),
        },
      ],
      [guest, { t: 'join', v: PROTOCOL_VERSION, page: 'test-page', name: 'Again' }],
      [guest, { t: 'start' }],
      [guest, { t: 'settings', settings: DEFAULT_SETTINGS }],
      [guest, { t: 'intent', intent: {} }],
      [null, { t: 'ready', ready: true }],
      [null, { t: 'chat', text: 'hi' }],
    ];
    for (const [seatId, msg] of cases) {
      const result = send(state, seatId === null ? 'c9' : 'c1', seatId, msg);
      expect(ofOf(result.out), msg.t).toBe(msg.t);
    }
  });
});

describe('seat holders', () => {
  const rejoin = (secret: string, page: string, takeover?: true): RoomMessage => ({
    t: 'rejoin',
    v: PROTOCOL_VERSION,
    page,
    seatSecret: secret,
    ...(takeover === undefined ? {} : { takeover }),
  });

  it('a page that comes back to its own seat is let in, even while its old socket looks connected', () => {
    // The page's welcome was lost: its seat still lists the old socket.
    const { state, seatIds } = room(1);
    const secret = state.seats[1]?.secret ?? '';
    const back = send(state, 'c7', null, rejoin(secret, 'page-c1'));
    expect(back.bind).toEqual({ conn: 'c7', seatId: seatIds[1] });
    expect(back.drop).toEqual(['c1']);
  });

  it('a rejoin from another page is refused while the seat’s page is connected', () => {
    const { state } = room(1);
    const secret = state.seats[1]?.secret ?? '';
    const stale = send(state, 'c8', null, rejoin(secret, 'other-page'));
    expect(errorOf(stale.out)).toBe('replaced');
    expect(
      stale.out.every(
        (o) => typeof o.to === 'object' && 'conn' in o.to && o.to.conn === 'c8',
      ),
    ).toBe(true);
    expect(stale.bind).toBeUndefined();
    expect(stale.drop).toEqual(['c8']);
    expect(stale.state).toBe(state);
  });

  it('a rejoin from another page takes a seat whose page is gone', () => {
    const { state, seatIds } = room(1);
    const away = reduceRoom(
      state,
      { kind: 'disconnect', seatId: seatIds[1] ?? '', conn: 'c1' },
      ctx(),
    ).state;
    const secret = away.seats[1]?.secret ?? '';
    const back = send(away, 'c8', null, rejoin(secret, 'other-page'));
    expect(back.bind).toEqual({ conn: 'c8', seatId: seatIds[1] });
    expect(back.state.seats[1]?.holder).toBe('other-page');
  });

  it('a takeover from another page moves the seat and closes the old socket', () => {
    const { state, seatIds } = room(1);
    const secret = state.seats[1]?.secret ?? '';
    const taken = send(state, 'c8', null, rejoin(secret, 'other-page', true));
    expect(taken.bind).toEqual({ conn: 'c8', seatId: seatIds[1] });
    expect(taken.drop).toEqual(['c1']);
    expect(taken.state.seats[1]?.holder).toBe('other-page');
  });
});

describe('an empty lobby', () => {
  it('makes the next player to join the host', () => {
    const { state, seatIds } = room(0);
    const empty = send(state, 'c0', seatIds[0] ?? '', { t: 'leave' }).state;
    expect(empty.seats).toEqual([]);
    const joined = send(empty, 'c5', null, {
      t: 'join',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      name: 'Ana',
    });
    expect(joined.state.hostSeatId).toBe(joined.bind?.seatId);
  });

  it('refuses the secret of a seat that has left', () => {
    const { state, seatIds } = room(1);
    const secret = state.seats[1]?.secret ?? '';
    const left = send(state, 'c1', seatIds[1] ?? '', { t: 'leave' }).state;
    expect(
      errorOf(
        send(left, 'c8', null, {
          t: 'rejoin',
          v: PROTOCOL_VERSION,
          page: 'test-page',
          seatSecret: secret,
        }).out,
      ),
    ).toBe('bad_secret');
  });
});

describe('a second connection', () => {
  it('takes over the seat and drops the old connection', () => {
    const { state, seatIds } = room(1);
    const secret = state.seats[1]?.secret ?? '';
    const second = send(state, 'c1b', null, {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'page-c1',
      seatSecret: secret,
    });
    expect(second.bind).toEqual({ conn: 'c1b', seatId: seatIds[1] });
    expect(second.drop).toEqual(['c1']);
  });

  it('ignores the old connection closing late', () => {
    const { state, seatIds } = room(1);
    const secret = state.seats[1]?.secret ?? '';
    const second = send(state, 'c1b', null, {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'page-c1',
      seatSecret: secret,
    }).state;
    const stale = reduceRoom(
      second,
      { kind: 'disconnect', seatId: seatIds[1] ?? '', conn: 'c1' },
      ctx(),
    );
    expect(stale.state).toBe(second);
    expect(stale.out).toEqual([]);
    const real = reduceRoom(
      second,
      { kind: 'disconnect', seatId: seatIds[1] ?? '', conn: 'c1b' },
      ctx(),
    );
    expect(real.state.seats[1]?.connected).toBe(false);
  });

  it('no longer lets the old connection act for the seat', () => {
    const { state, seatIds } = room(1);
    const secret = state.seats[1]?.secret ?? '';
    const second = send(state, 'c1b', null, {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'page-c1',
      seatSecret: secret,
    }).state;
    for (const msg of [
      { t: 'ready', ready: true },
      { t: 'chat', text: 'from the old tab' },
      { t: 'leave' },
    ] as const) {
      const stale = send(second, 'c1', seatIds[1] ?? '', msg);
      expect(stale.state, msg.t).toBe(second);
      expect(errorOf(stale.out), msg.t).toBe('bad_message');
      expect(stale.out, msg.t).toHaveLength(1);
    }
  });
});

describe('host controls', () => {
  it('only the host may start', () => {
    const { state, seatIds } = room(1);
    expect(
      errorOf(send(readyAll(state, seatIds), 'c1', seatIds[1] ?? '', { t: 'start' }).out),
    ).toBe('not_host');
  });

  it('waits until everyone is ready', () => {
    const { state, seatIds } = room(2);
    const someReady = send(state, 'c0', seatIds[0] ?? '', {
      t: 'ready',
      ready: true,
    }).state;
    expect(errorOf(send(someReady, 'c0', seatIds[0] ?? '', { t: 'start' }).out)).toBe(
      'not_ready',
    );
  });

  it('needs the game’s minimum number of players', () => {
    const { state, seatIds } = room(0);
    expect(
      errorOf(send(readyAll(state, seatIds), 'c0', seatIds[0] ?? '', { t: 'start' }).out),
    ).toBe('not_ready');
  });

  it('only the host may change settings', () => {
    const { state, seatIds } = room(1);
    const settings = { ...DEFAULT_SETTINGS, seatOrder: 'random' as const };
    expect(
      errorOf(send(state, 'c1', seatIds[1] ?? '', { t: 'settings', settings }).out),
    ).toBe('not_host');
    expect(
      send(state, 'c0', seatIds[0] ?? '', { t: 'settings', settings }).state.settings,
    ).toEqual(settings);
  });

  it('starts the game with the options the host chose', () => {
    const asked: unknown[] = [];
    const game = {
      ...withRounds,
      create: (players: readonly string[], _seed: string, options: GameOptions) => {
        asked.push(options);
        return counterGame.create(players, '', {});
      },
    };
    const { state, seatIds } = room(1);
    const settings = { ...DEFAULT_SETTINGS, options: { rounds: 1 } };
    const set = reduceRoom(
      state,
      {
        kind: 'msg',
        conn: 'c0',
        seatId: seatIds[0] ?? '',
        msg: { t: 'settings', settings },
      },
      { ...ctx(), game },
    ).state;
    reduceRoom(
      readyAll(set, seatIds, game),
      { kind: 'msg', conn: 'c0', seatId: seatIds[0] ?? '', msg: { t: 'start' } },
      { ...ctx(), game },
    );
    expect(asked).toEqual([{ rounds: 1 }]);
  });

  it('tells a game who hosts its table, wherever they sit', () => {
    const hosts: unknown[] = [];
    const game = {
      ...counterGame,
      create: (
        players: readonly string[],
        _seed: string,
        _options: GameOptions,
        _carried?: unknown,
        host?: string,
      ) => {
        hosts.push(host);
        return counterGame.create(players, '', {});
      },
    };
    const { state, seatIds } = room(2);
    const moved = { ...readyAll(state, seatIds), hostSeatId: seatIds[1] ?? '' };
    reduceRoom(
      moved,
      { kind: 'msg', conn: 'c1', seatId: seatIds[1] ?? '', msg: { t: 'start' } },
      { ...ctx(), game },
    );
    expect(hosts).toEqual([seatIds[1]]);
  });

  it('refuses options the game doesn’t have', () => {
    const { state, seatIds } = room(1);
    const settings = { ...DEFAULT_SETTINGS, options: { rounds: 1 } };
    const refused = send(state, 'c0', seatIds[0] ?? '', { t: 'settings', settings });
    expect(errorOf(refused.out)).toBe('illegal');
    expect(refused.state).toBe(state);
  });

  it('asks everyone to ready again when the settings change', () => {
    const { state, seatIds } = room(2);
    const ready = readyAll(state, seatIds);
    const settings = { ...DEFAULT_SETTINGS, seatOrder: 'random' as const };
    const changed = send(ready, 'c0', seatIds[0] ?? '', { t: 'settings', settings });
    expect(changed.state.seats.map((s) => s.ready)).toEqual([false, false, false]);
  });

  it('passes to the earliest remaining player when the host leaves the lobby', () => {
    const { state, seatIds } = room(2);
    const left = send(state, 'c0', seatIds[0] ?? '', { t: 'leave' }).state;
    expect(left.seats.map((s) => s.id)).toEqual(seatIds.slice(1));
    expect(left.hostSeatId).toBe(seatIds[1]);
  });

  it('starts the game in join order by default', () => {
    const { state, seatIds } = room(2);
    const started = send(readyAll(state, seatIds), 'c0', seatIds[0] ?? '', {
      t: 'start',
    }).state;
    expect(started.phase).toBe('playing');
    expect(started.seats.map((s) => s.id)).toEqual(seatIds);
  });

  it('seats players in a seeded random order when asked', () => {
    const random = { ...DEFAULT_SETTINGS, seatOrder: 'random' as const };
    const orders = [0, 1].map(() => {
      const { state, seatIds } = room(3, random);
      return send(readyAll(state, seatIds), 'c0', seatIds[0] ?? '', {
        t: 'start',
      }).state.seats.map((s) => s.name);
    });
    expect(orders[0]).toEqual(orders[1]);
    expect(orders[0]).not.toEqual(['Host', 'P1', 'P2', 'P3']);
  });
});

describe('room messages', () => {
  it('go to each connected seat separately and never carry a seat secret', () => {
    const { state, seatIds } = room(2);
    const out = send(state, 'c1', seatIds[1] ?? '', { t: 'ready', ready: true }).out;
    expect(out.map((o) => o.to)).toEqual(seatIds.map((seatId) => ({ seatId })));

    // Every secret ever handed out, each only in its own seat's welcome.
    const welcomes = sent.flatMap(({ msg }) => (msg.t === 'welcome' ? [msg] : []));
    const secrets = welcomes.map(
      (w: Extract<ServerMessage, { t: 'welcome' }>) => w.seatSecret,
    );
    expect(secrets.length).toBeGreaterThan(10);
    for (const { msg } of sent) {
      if (msg.t !== 'welcome') assertNoLeaks(msg, secrets);
    }
  });
});
