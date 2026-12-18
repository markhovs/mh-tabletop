import type { GameModule } from '../game';
import {
  DEFAULT_SETTINGS,
  PROTOCOL_VERSION,
  type RoomSettings,
  type RoomView,
} from '../protocol';
import { createRng } from '../rng';
import { createRoom, nextDeadline, reduceRoom } from '../room/core';
import type {
  RoomInput,
  RoomMessage,
  RoomResult,
  RoomState,
  SavedRoom,
} from '../room/types';
import { counterGame } from './counter-game';

/**
 * A room with named players, each on a page and connection of their own, and a
 * clock that only moves when told to. Host, Ana and Ben sit down; `started`
 * also starts the game.
 */
export function testTable({
  started = true,
  game = counterGame as GameModule<unknown, unknown, unknown>,
  settings = {},
  guests = ['Ana', 'Ben'],
}: {
  started?: boolean;
  game?: GameModule<unknown, unknown, unknown>;
  settings?: Partial<RoomSettings>;
  guests?: string[];
} = {}) {
  const v = PROTOCOL_VERSION;
  const rng = createRng('table');
  let now = 1_000;
  const created = createRoom({
    code: 'ABCD2345',
    gameId: game.id,
    hostName: 'Host',
    settings: { ...DEFAULT_SETTINGS, ...settings },
    now,
  });
  let state: RoomState = created.state;
  let rules = game;
  const step = (input: RoomInput): RoomResult => {
    const result = reduceRoom(state, input, { now, game: rules, rng });
    state = result.state;
    return result;
  };
  const seat = (name: string) => {
    const found = state.seats.find((s) => s.name === name);
    if (found === undefined) throw new Error(`${name} has no seat`);
    return found;
  };
  /** A message from a connection that has no seat. */
  const stranger = (conn: string, msg: RoomMessage) =>
    step({ kind: 'msg', conn, seatId: null, msg });
  const from = (name: string, msg: RoomMessage) =>
    step({ kind: 'msg', conn: seat(name).conn ?? '', seatId: seat(name).id, msg });
  const rejoin = (conn: string, seatSecret: string) =>
    stranger(conn, { t: 'rejoin', v, page: `page-${conn}`, seatSecret });
  const join = (name: string, conn = `conn-${name}`) =>
    stranger(conn, { t: 'join', v, page: `page-${conn}`, name });
  const away = (name: string) =>
    step({ kind: 'disconnect', seatId: seat(name).id, conn: seat(name).conn ?? '' });
  const back = (name: string) => rejoin(`conn-${name}-again`, seat(name).secret);
  const claim = (conn: string, seatId: string, page = `page-${conn}`) =>
    stranger(conn, { t: 'claim', v, page, seatId });
  const answer = (name: string, allow: boolean, id = state.claims[0]?.id ?? 'none') =>
    from(name, { t: 'admit', claim: id, allow });
  const ready = () => {
    for (const s of state.seats) {
      if (s.connected) from(s.name, { t: 'ready', ready: true });
    }
  };
  /** Moves the clock on, ringing the room's alarm each time it falls due. */
  const wait = (ms: number): RoomResult[] => {
    const until = now + ms;
    const rung: RoomResult[] = [];
    for (;;) {
      const due = nextDeadline(state);
      if (due === null || due > until) break;
      if (rung.length > 1_000) throw new Error('the alarm never stops ringing');
      now = Math.max(now, due);
      rung.push(step({ kind: 'timer', turnKey: state.turn?.key ?? null }));
    }
    now = until;
    return rung;
  };
  /** Plays the first legal move for whoever is to move, until the game is over. */
  const playOut = () => {
    for (let guard = 0; state.phase === 'playing'; guard++) {
      if (guard > 500) throw new Error('the game did not finish');
      const id = game.activePlayers(state.game)[0] ?? '';
      const mover = state.seats.find((s) => s.id === id);
      if (mover === undefined) throw new Error(`nobody sits at ${id}`);
      from(mover.name, { t: 'intent', intent: game.legalIntents(state.game, id)[0] });
    }
  };

  /** The same where some seats move by themselves: the clock runs whenever the room waits for it. */
  const playOutWithTimers = () => {
    for (let guard = 0; state.phase === 'playing'; guard++) {
      if (guard > 500) throw new Error('the game did not finish');
      const id = game.activePlayers(state.game)[0] ?? '';
      const mover = state.seats.find((s) => s.id === id);
      if (mover?.connected === true) {
        from(mover.name, { t: 'intent', intent: game.legalIntents(state.game, id)[0] });
      } else {
        wait((nextDeadline(state) ?? now) - now);
      }
    }
  };

  rejoin('conn-Host', created.hostSeat.secret);
  for (const name of guests) join(name);
  if (started) {
    ready();
    from('Host', { t: 'start' });
  }
  return {
    state: (): RoomState => state,
    now: () => now,
    /** Puts the room in another state, such as one an older version saved. */
    /** The server is updated to these rules, from the next input on. */
    update: (next: GameModule<unknown, unknown, unknown>) => {
      rules = next;
    },
    load: (saved: SavedRoom, restore: (saved: SavedRoom) => RoomState) => {
      state = restore(saved);
    },
    /** Whoever is host now, by name. */
    host: () => state.seats.find((s) => s.id === state.hostSeatId)?.name,
    seat,
    step,
    stranger,
    from,
    rejoin,
    join,
    away,
    back,
    claim,
    answer,
    ready,
    wait,
    playOut,
    playOutWithTimers,
  };
}

/** The room views in `result`, by the name of the seat each was for. */
export function viewsIn(result: RoomResult): Record<string, RoomView<unknown>> {
  const views: Record<string, RoomView<unknown>> = {};
  for (const { msg } of result.out) {
    if (msg.t !== 'room') continue;
    const you = msg.view.seats.find((s) => s.id === msg.view.you);
    views[you?.name ?? ''] = msg.view;
  }
  return views;
}

/** The refusal `conn` was sent, if any. */
export function errorTo(result: RoomResult, conn: string) {
  for (const { to, msg } of result.out) {
    if (msg.t !== 'error' || typeof to !== 'object' || !('conn' in to)) continue;
    if (to.conn === conn) return { code: msg.code, of: msg.of };
  }
  return null;
}
