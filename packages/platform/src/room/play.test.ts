import { describe, expect, it } from 'vitest';

import type { GameModule } from '../game';
import {
  DEFAULT_SETTINGS,
  PROTOCOL_VERSION,
  parseClientMessage,
  type RoomSettings,
} from '../protocol';
import { createRng } from '../rng';
import {
  type CounterIntent,
  type CounterState,
  counterGame,
} from '../testing/counter-game';
import { createRoom, nextDeadline, reduceRoom, restoreRoom } from './core';
import type { Outgoing, RoomMessage, RoomState } from './types';
import { roomViewFor } from './views';

const autoCounter: GameModule<CounterState, CounterIntent, CounterState> = {
  ...counterGame,
  autoMove: () => ({ add: 1 }),
};

type AnyGame = GameModule<unknown, unknown, unknown>;

function harness(
  game: AnyGame = counterGame as AnyGame,
  settings: RoomSettings = DEFAULT_SETTINGS,
) {
  const ctx = (now: number) => ({ now, game, rng: createRng('play') });
  const send = (
    state: RoomState,
    seatId: string | null,
    msg: RoomMessage,
    now = 1_000,
    // The seat's own connection, as the adapter would send it.
    conn = state.seats.find((s) => s.id === seatId)?.conn ?? 'conn-new',
  ) => reduceRoom(state, { kind: 'msg', conn, seatId, msg }, ctx(now));
  const created = createRoom({
    code: 'ABCD2345',
    gameId: game.id,
    hostName: 'Host',
    settings,
    now: 0,
  });
  let state = send(
    created.state,
    null,
    {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      seatSecret: created.hostSeat.secret,
    },
    1_000,
    `conn-${created.hostSeat.id}`,
  ).state;
  const guest = send(
    state,
    null,
    { t: 'join', v: PROTOCOL_VERSION, page: 'guest-page', name: 'Guest' },
    1_000,
    'conn-guest',
  );
  state = guest.state;
  const host = created.hostSeat.id;
  const other = guest.bind?.seatId ?? '';
  state = send(state, host, { t: 'ready', ready: true }).state;
  state = send(state, other, { t: 'ready', ready: true }).state;
  state = send(state, host, { t: 'start' }).state;
  const active = (s: RoomState) => game.activePlayers(s.game)[0] ?? '';
  /** The seat's current connection closes. */
  const away = (s: RoomState, seatId: string, now: number) =>
    reduceRoom(
      s,
      {
        kind: 'disconnect',
        seatId,
        conn: s.seats.find((x) => x.id === seatId)?.conn ?? '',
      },
      ctx(now),
    ).state;
  return { state, host, other, send, ctx, active, away };
}

const errorOf = (out: Outgoing[]) => {
  const msg = out.find((o) => o.msg.t === 'error')?.msg;
  return msg?.t === 'error' ? msg.code : undefined;
};

describe('moves', () => {
  it('stamps every room view with the server time it was sent', () => {
    const { state, send, active } = harness();
    const result = send(state, active(state), { t: 'intent', intent: { add: 1 } }, 4_321);
    const rooms = result.out.filter((o) => o.msg.t === 'room');
    expect(rooms.length).toBeGreaterThan(0);
    for (const { msg } of rooms) expect(msg.t === 'room' && msg.now).toBe(4_321);
  });

  it('a legal move is recorded and starts a new turn', () => {
    const { state, send, active } = harness();
    const moved = send(state, active(state), { t: 'intent', intent: { add: 2 } }).state;
    expect(moved.intents).toEqual([{ seatId: active(state), intent: { add: 2 } }]);
    expect(moved.turn?.key).not.toBe(state.turn?.key);
  });

  it('refuses a move out of turn', () => {
    const { state, send, host, other, active } = harness();
    const waiting = active(state) === host ? other : host;
    expect(errorOf(send(state, waiting, { t: 'intent', intent: { add: 1 } }).out)).toBe(
      'not_your_turn',
    );
  });

  it('refuses an intent the game does not recognise', () => {
    const { state, send, active } = harness();
    const result = send(state, active(state), { t: 'intent', intent: { add: 7 } });
    expect(errorOf(result.out)).toBe('illegal');
    expect(result.state).toBe(state);
  });

  it('finishes the game and reports the winner', () => {
    const h = harness();
    let state = h.state;
    for (let guard = 0; state.phase === 'playing'; guard++) {
      if (guard > 50) throw new Error('the game did not finish');
      state = h.send(state, h.active(state), { t: 'intent', intent: { add: 3 } }).state;
    }
    expect(state.phase).toBe('finished');
    expect(state.turn).toBeNull();
    const last = h.send(state, h.host, { t: 'intent', intent: { add: 1 } });
    expect(errorOf(last.out)).toBe('illegal');
    const view = h.send(state, h.host, { t: 'chat', text: 'gg' }).state;
    expect(counterGame.result(view.game as CounterState)?.winners).toHaveLength(1);
  });
});

describe('turn timers', () => {
  const timed = { ...DEFAULT_SETTINGS, turnTimerSec: 30 as const };

  it('cannot be switched on for a game without an automatic move', () => {
    const created = createRoom({
      code: 'ABCD2345',
      gameId: 'counter',
      hostName: 'H',
      settings: DEFAULT_SETTINGS,
      now: 0,
    });
    const { send } = harness();
    const host = send(created.state, null, {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      seatSecret: created.hostSeat.secret,
    });
    expect(
      errorOf(
        send(host.state, created.hostSeat.id, { t: 'settings', settings: timed }).out,
      ),
    ).toBe('illegal');
  });

  it('sets a deadline and auto-moves when it passes', () => {
    const { state, ctx } = harness(autoCounter as AnyGame, timed);
    expect(state.turn?.deadline).toBe(1_000 + 30_000);
    expect(nextDeadline(state)).toBe(31_000);
    const key = state.turn?.key ?? '';
    const early = reduceRoom(state, { kind: 'timer', turnKey: key }, ctx(30_999));
    expect(early.state).toBe(state);
    const due = reduceRoom(state, { kind: 'timer', turnKey: key }, ctx(31_000));
    expect(due.state.intents).toHaveLength(1);
    expect(due.state.turn?.key).not.toBe(key);
  });

  it('ignores a timer for a turn that has already moved on', () => {
    const { state, ctx } = harness(autoCounter as AnyGame, timed);
    const stale = reduceRoom(state, { kind: 'timer', turnKey: 'old' }, ctx(99_000));
    expect(stale.state).toBe(state);
    expect(stale.out).toEqual([]);
  });

  it('gives a disconnected player the grace period, then moves for them', () => {
    const grace = { ...DEFAULT_SETTINGS, disconnectGraceSec: 60 as const };
    const h = harness(autoCounter as AnyGame, grace);
    const { state, ctx, active } = h;
    expect(state.turn?.deadline).toBeNull();
    const away = h.away(state, active(state), 5_000);
    expect(away.turn?.deadline).toBe(65_000);
    const due = reduceRoom(
      away,
      { kind: 'timer', turnKey: away.turn?.key ?? '' },
      ctx(65_000),
    );
    expect(due.state.intents).toEqual([{ seatId: active(state), intent: { add: 1 } }]);
  });
});

describe('a player who is away for longer', () => {
  const grace = { ...DEFAULT_SETTINGS, disconnectGraceSec: 60 as const };
  const add = { t: 'intent' as const, intent: { add: 1 } };
  /** The guest is away from 5 s on, and their first turn has just been played for them. */
  const absent = (settings: RoomSettings = grace) => {
    const h = harness(autoCounter as AnyGame, settings);
    let state =
      h.active(h.state) === h.other ? h.state : h.send(h.state, h.host, add).state;
    state = h.away(state, h.other, 5_000);
    const ring = (s: RoomState) => {
      const now = s.turn?.deadline ?? 0;
      const turnKey = s.turn?.key ?? '';
      return reduceRoom(s, { kind: 'timer', turnKey }, h.ctx(now)).state;
    };
    return { ...h, state: ring(state), ring };
  };

  it('is waited for once: their next turns are played for them at a steady pace', () => {
    const h = absent();
    expect(h.active(h.state)).toBe(h.host);
    const next = h.send(h.state, h.host, add, 100_000).state;
    expect(next.turn?.deadline).toBe(102_000);
    const after = h.ring(next);
    expect(after.intents.at(-1)?.seatId).toBe(h.other);
    expect(h.send(after, h.host, add, 200_000).state.turn?.deadline).toBe(202_000);
  });

  it('is waited for again once they have been back', () => {
    const h = absent();
    const seatSecret = h.state.seats.find((s) => s.id === h.other)?.secret ?? '';
    const back = h.send(
      h.state,
      null,
      { t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret },
      90_000,
      'conn-back',
    ).state;
    const theirs = h.send(back, h.host, add, 100_000).state;
    expect(theirs.turn?.deadline).toBeNull();
    expect(h.away(theirs, h.other, 101_000).turn?.deadline).toBe(161_000);
  });

  it('only counts absence: at a table that waits for the absent, the clock stays whole', () => {
    const h = absent({ ...grace, disconnectGraceSec: 0, turnTimerSec: 30 });
    const next = h.send(h.state, h.host, add, 100_000).state;
    expect(next.turn?.deadline).toBe(130_000);
  });

  it('is not somebody who was gone for a moment when their clock ran out', () => {
    const h = absent({ ...grace, turnTimerSec: 30 });
    expect(h.state.turn?.startedAt).toBeLessThan(65_000);
    const next = h.send(h.state, h.host, add, 40_000).state;
    expect(next.turn?.deadline).toBe(70_000);
  });

  it('is nobody who is here but slow', () => {
    const h = harness(autoCounter as AnyGame, { ...grace, turnTimerSec: 30 });
    const late = h.active(h.state);
    const turnKey = h.state.turn?.key ?? '';
    const moved = reduceRoom(h.state, { kind: 'timer', turnKey }, h.ctx(31_000)).state;
    const gone = h.away(moved, late, 32_000);
    const theirs = h.send(gone, h.active(gone), add, 40_000).state;
    expect(theirs.turn?.deadline).toBe(70_000);
  });

  it('is waited for as before in a room saved by an older version', () => {
    const { state } = absent();
    const older = { ...state, seats: state.seats.map(({ stoodIn: _, ...seat }) => seat) };
    expect(restoreRoom(older).seats.map((s) => s.stoodIn)).toEqual([false, false]);
  });
});

describe('steps with their own time', () => {
  const timed = { ...DEFAULT_SETTINGS, turnTimerSec: 60 as const };
  const stepped = (stepSeconds: (state: CounterState, turnSec: number) => number) =>
    ({ ...autoCounter, stepSeconds }) as AnyGame;
  const turnShown = (out: Outgoing[]) => {
    const msg = out.find((o) => o.msg.t === 'room')?.msg;
    return msg?.t === 'room' ? msg.view.turn : undefined;
  };

  it('gives a step the time the game asks for, and tells everyone', () => {
    const h = harness(
      stepped((state, turnSec) => (state.turn === 0 ? turnSec : 20)),
      timed,
    );
    expect(h.state.turn?.deadline).toBe(1_000 + 60_000);
    const move = { t: 'intent' as const, intent: { add: 1 } };
    const result = h.send(h.state, h.active(h.state), move, 5_000);
    expect(result.state.turn?.deadline).toBe(5_000 + 20_000);
    expect(turnShown(result.out)).toMatchObject({ deadline: 25_000, seconds: 20 });
  });

  it('never asks for step times at a table without a clock', () => {
    const h = harness(
      stepped(() => {
        throw new Error('asked for a time');
      }),
    );
    const move = { t: 'intent' as const, intent: { add: 1 } };
    const result = h.send(h.state, h.active(h.state), move);
    expect(turnShown(result.out)).toMatchObject({ deadline: null, seconds: null });
  });

  it('shows a disconnected player’s grace as the length of the clock', () => {
    const grace = { ...DEFAULT_SETTINGS, disconnectGraceSec: 60 as const };
    const h = harness(autoCounter as AnyGame, grace);
    const away = h.away(h.state, h.active(h.state), 5_000);
    const other = away.seats.find((s) => s.connected)?.id ?? '';
    expect(roomViewFor(away, other, h.ctx(6_000)).turn).toMatchObject({
      deadline: 65_000,
      seconds: 60,
    });
  });
});

describe('players who may move without being waited for', () => {
  const timed = { ...DEFAULT_SETTINGS, turnTimerSec: 30 as const };
  /** Everyone may wave at any time, which adds nothing and takes no turn. */
  const waving = {
    ...autoCounter,
    optionalPlayers: (state: CounterState) =>
      state.players.filter((p) => !counterGame.activePlayers(state).includes(p)),
    apply: (state: CounterState, player: string, intent: CounterIntent) =>
      counterGame.activePlayers(state).includes(player)
        ? counterGame.apply(state, player, intent)
        : { ok: true as const, state: { ...state } },
  } as AnyGame;

  it('takes their move, and leaves the clock of the one they wait for alone', () => {
    const h = harness(waving, timed);
    const waiting = h.active(h.state) === h.host ? h.other : h.host;
    const { state } = h.send(
      h.state,
      waiting,
      { t: 'intent', intent: { add: 1 } },
      9_000,
    );
    expect(state.intents).toEqual([{ seatId: waiting, intent: { add: 1 } }]);
    expect(state.turn).toEqual(h.state.turn);
  });

  it('never moves for them when time runs out', () => {
    const h = harness(waving, timed);
    const key = h.state.turn?.key ?? '';
    const { state } = reduceRoom(h.state, { kind: 'timer', turnKey: key }, h.ctx(31_000));
    expect(state.intents.map((i) => i.seatId)).toEqual([h.active(h.state)]);
  });

  it('still refuses everyone else', () => {
    const nobody = { ...waving, optionalPlayers: () => [] };
    const h = harness(nobody, timed);
    const waiting = h.active(h.state) === h.host ? h.other : h.host;
    const { out } = h.send(h.state, waiting, { t: 'intent', intent: { add: 1 } });
    expect(errorOf(out)).toBe('not_your_turn');
  });
});

describe('after the game', () => {
  it('the host can start a rematch with the same seats', () => {
    const h = harness();
    let state = h.state;
    for (let guard = 0; state.phase === 'playing'; guard++) {
      if (guard > 50) throw new Error('the game did not finish');
      state = h.send(state, h.active(state), { t: 'intent', intent: { add: 3 } }).state;
    }
    expect(errorOf(h.send(state, h.other, { t: 'rematch' }).out)).toBe('not_host');
    const again = h.send(state, h.host, { t: 'rematch' }).state;
    expect(again.phase).toBe('playing');
    expect(again.seats.map((s) => s.id)).toEqual(state.seats.map((s) => s.id));
    expect((again.game as CounterState).total).toBe(0);
    expect(again.intents).toEqual([]);
    // Everyone can tell one game from the next, also after missing the change.
    expect([state.gameNumber, again.gameNumber]).toEqual([1, 2]);
  });

  it('keeps every seat while everyone is away, so the game resumes', () => {
    const h = harness();
    const { state, host, other, send } = h;
    const away = h.away(h.away(state, host, 2_000), other, 2_000);
    expect(away.phase).toBe('playing');
    expect(away.seats.every((s) => !s.connected)).toBe(true);
    const secret = away.seats.find((s) => s.id === host)?.secret ?? '';
    const back = send(away, null, {
      t: 'rejoin',
      v: PROTOCOL_VERSION,
      page: 'test-page',
      seatSecret: secret,
    });
    expect(back.bind?.seatId).toBe(host);
    expect(back.state.game).toEqual(state.game);
  });
});

describe('an empty table', () => {
  it('pauses automatic moves while nobody is connected, and restarts the clock on return', () => {
    const settings = { ...DEFAULT_SETTINGS, turnTimerSec: 30 as const };
    const h = harness(autoCounter as AnyGame, settings);
    const empty = h.away(h.away(h.state, h.host, 2_000), h.other, 2_000);
    expect(empty.turn?.deadline).toBeNull();
    const late = reduceRoom(
      empty,
      { kind: 'timer', turnKey: empty.turn?.key ?? '' },
      h.ctx(10_000_000),
    );
    expect(late.state).toBe(empty);
    const secret = empty.seats.find((s) => s.id === h.host)?.secret ?? '';
    const back = h.send(
      empty,
      null,
      { t: 'rejoin', v: PROTOCOL_VERSION, page: 'test-page', seatSecret: secret },
      10_000_000,
      'conn-back',
    );
    expect(back.state.turn?.startedAt).toBe(10_000_000);
    expect(back.state.turn?.deadline).toBe(10_030_000);
  });
});

describe('automatic moves the game refuses', () => {
  const timed = { ...DEFAULT_SETTINGS, turnTimerSec: 30 as const };

  it('fall back to the first legal move', () => {
    const stubborn = {
      ...autoCounter,
      autoMove: () => ({ add: 7 }),
    } as unknown as AnyGame;
    const { state, ctx } = harness(stubborn, timed);
    const due = reduceRoom(
      state,
      { kind: 'timer', turnKey: state.turn?.key ?? '' },
      ctx(31_000),
    );
    expect(due.state.intents).toHaveLength(1);
  });

  it('stop the alarm when nothing can be played', () => {
    const stuck = {
      ...autoCounter,
      autoMove: () => ({ add: 7 }),
      legalIntents: () => [],
    } as unknown as AnyGame;
    const { state, ctx } = harness(stuck, timed);
    const due = reduceRoom(
      state,
      { kind: 'timer', turnKey: state.turn?.key ?? '' },
      ctx(31_000),
    );
    expect(due.state.turn?.deadline).toBeNull();
    expect(nextDeadline(due.state)).toBeNull();
  });
});

describe('leaving a finished game', () => {
  function finished() {
    const h = harness();
    let state = h.state;
    for (let guard = 0; state.phase === 'playing'; guard++) {
      if (guard > 50) throw new Error('the game did not finish');
      state = h.send(state, h.active(state), { t: 'intent', intent: { add: 3 } }).state;
    }
    return { ...h, state };
  }

  it('hands the host role on and leaves the seat out of the rematch', () => {
    const h = finished();
    const left = h.send(h.state, h.host, { t: 'leave' }).state;
    expect(left.hostSeatId).toBe(h.other);
    // The result still names them, but nobody sits there any more.
    expect(left.seats.filter((s) => !s.open).map((s) => s.id)).toEqual([h.other]);
    expect(left.seats.find((s) => s.id === h.host)).toMatchObject({
      open: true,
      connected: false,
      holder: null,
    });
    expect(errorOf(h.send(left, h.other, { t: 'rematch' }).out)).toBe('not_ready');
  });
});

describe('chat', () => {
  it('reaches everyone, cleaned and attributed', () => {
    const { state, host, send } = harness();
    const parsed = parseClientMessage(JSON.stringify({ t: 'chat', text: '  hi​ there ' }));
    if (!parsed.ok) throw new Error('chat did not parse');
    const out = send(state, host, parsed.msg as RoomMessage, 4_000).out;
    expect(out).toEqual([
      {
        to: 'all',
        msg: {
          t: 'chat',
          id: expect.any(String),
          from: host,
          name: 'Host',
          watching: false,
          text: 'hi there',
          at: 4_000,
        },
      },
    ]);
  });
});
