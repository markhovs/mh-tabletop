import { newId, newSeatSecret } from '../ids';
import type { ClientMessage, ErrorCode, RoomSettings } from '../protocol';
import { createRng, newSeed, type Rng } from '../rng';
import { LIMITS } from '../text';
import type { Outgoing, RoomCtx, RoomInput, RoomResult, RoomState, Seat } from './types';
import { viewsForAll } from './views';

export function createRoom(p: {
  code: string;
  gameId: string;
  hostName: string;
  settings: RoomSettings;
  now: number;
}): { state: RoomState; hostSeat: Seat } {
  const hostSeat: Seat = {
    id: newId('seat'),
    secret: newSeatSecret(),
    name: p.hostName,
    connected: false,
    ready: false,
    joinedAt: p.now,
  };
  return {
    hostSeat,
    state: {
      code: p.code,
      gameId: p.gameId,
      phase: 'lobby',
      hostSeatId: hostSeat.id,
      seats: [hostSeat],
      settings: p.settings,
      game: null,
      seed: null,
      intents: [],
      turn: null,
      createdAt: p.now,
      updatedAt: p.now,
    },
  };
}

/** Compares two strings in time that depends only on their lengths. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function uniqueName(name: string, seats: readonly Seat[]): string {
  const taken = new Set(seats.map((s) => s.name));
  if (!taken.has(name)) return name;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const candidate = `${name.slice(0, LIMITS.nameMax - suffix.length)}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}

function seedFrom(rng: Rng): string {
  return Array.from({ length: 4 }, () =>
    rng
      .int(2 ** 32)
      .toString(16)
      .padStart(8, '0'),
  ).join('');
}

const MESSAGES: Record<ErrorCode, string> = {
  bad_message: 'That message was not understood.',
  version: 'Please reload: the game has been updated.',
  room_full: 'This room is full.',
  already_started: 'The game has already started.',
  bad_secret: 'That seat could not be resumed.',
  not_host: 'Only the host can do that.',
  not_ready: 'Not everyone is ready yet.',
  not_your_turn: 'It is not your turn.',
  illegal: 'That move is not allowed.',
  rate_limited: 'Slow down a little.',
};

const error = (conn: string, code: ErrorCode, message = MESSAGES[code]): Outgoing => ({
  to: { conn },
  msg: { t: 'error', code, message },
});

export function turnFor(
  state: RoomState,
  game: unknown,
  ctx: RoomCtx,
): RoomState['turn'] {
  const seconds = state.settings.turnTimerSec;
  return {
    key: ctx.game.turnKey(game),
    deadline: seconds > 0 ? ctx.now + seconds * 1000 : null,
  };
}

/**
 * The room's whole behaviour as one pure step. The adapter feeds it messages,
 * disconnects, and timer alarms, applies `bind`, and delivers `out`. After a
 * `leave` message the adapter closes that connection.
 */
export function reduceRoom(state: RoomState, input: RoomInput, ctx: RoomCtx): RoomResult {
  switch (input.kind) {
    case 'disconnect':
      return changed(state, ctx, {
        seats: state.seats.map((s) =>
          s.id === input.seatId ? { ...s, connected: false } : s,
        ),
      });
    case 'timer':
      return { state, out: [] };
    case 'msg':
      return onMessage(state, input.conn, input.seatId, input.msg, ctx);
  }
}

function changed(state: RoomState, ctx: RoomCtx, patch: Partial<RoomState>): RoomResult {
  const next = { ...state, ...patch, updatedAt: ctx.now };
  return { state: next, out: viewsForAll(next, ctx) };
}

function onMessage(
  state: RoomState,
  conn: string,
  seatId: string | null,
  msg: ClientMessage,
  ctx: RoomCtx,
): RoomResult {
  const refuse = (code: ErrorCode, message?: string): RoomResult => ({
    state,
    out: [error(conn, code, message)],
  });

  if (msg.t === 'join' || msg.t === 'rejoin') {
    if (seatId !== null) return refuse(msg.t === 'rejoin' ? 'bad_secret' : 'bad_message');
    return msg.t === 'join'
      ? join(state, conn, msg.name, ctx)
      : rejoin(state, conn, msg.seatSecret, ctx);
  }

  const seat = state.seats.find((s) => s.id === seatId);
  if (seat === undefined) return refuse('bad_message', 'Join the room first.');
  const isHost = seat.id === state.hostSeatId;

  switch (msg.t) {
    case 'ready':
      if (state.phase !== 'lobby') return refuse('already_started');
      return changed(state, ctx, {
        seats: state.seats.map((s) =>
          s.id === seat.id ? { ...s, ready: msg.ready } : s,
        ),
      });
    case 'settings':
      if (!isHost) return refuse('not_host');
      if (state.phase !== 'lobby') return refuse('already_started');
      return changed(state, ctx, { settings: msg.settings });
    case 'start':
      if (!isHost) return refuse('not_host');
      if (state.phase !== 'lobby') return refuse('already_started');
      return start(state, ctx, refuse);
    case 'leave':
      return leave(state, seat, ctx);
    default:
      return refuse('bad_message');
  }
}

function join(state: RoomState, conn: string, name: string, ctx: RoomCtx): RoomResult {
  if (state.phase !== 'lobby') return { state, out: [error(conn, 'already_started')] };
  if (state.seats.length >= ctx.game.maxPlayers)
    return { state, out: [error(conn, 'room_full')] };
  const seat: Seat = {
    id: newId('seat'),
    secret: newSeatSecret(),
    name: uniqueName(name, state.seats),
    connected: true,
    ready: false,
    joinedAt: ctx.now,
  };
  const result = changed(state, ctx, { seats: [...state.seats, seat] });
  return {
    ...result,
    bind: { conn, seatId: seat.id },
    out: [
      { to: { conn }, msg: { t: 'welcome', seatId: seat.id, seatSecret: seat.secret } },
      ...result.out,
    ],
  };
}

function rejoin(
  state: RoomState,
  conn: string,
  secret: string,
  ctx: RoomCtx,
): RoomResult {
  // Check every seat so the time taken does not reveal which one matched.
  let found: Seat | undefined;
  for (const seat of state.seats) if (sameSecret(seat.secret, secret)) found = seat;
  if (found === undefined) return { state, out: [error(conn, 'bad_secret')] };
  const seat = found;
  const result = changed(state, ctx, {
    seats: state.seats.map((s) => (s.id === seat.id ? { ...s, connected: true } : s)),
  });
  return {
    ...result,
    bind: { conn, seatId: seat.id },
    out: [
      { to: { conn }, msg: { t: 'welcome', seatId: seat.id, seatSecret: seat.secret } },
      ...result.out,
    ],
  };
}

function start(
  state: RoomState,
  ctx: RoomCtx,
  refuse: (code: ErrorCode, message?: string) => RoomResult,
): RoomResult {
  if (state.seats.length < ctx.game.minPlayers) {
    return refuse(
      'not_ready',
      `This game needs at least ${ctx.game.minPlayers} players.`,
    );
  }
  if (state.seats.some((s) => !s.ready)) return refuse('not_ready');
  const rng = ctx.rng ?? createRng(newSeed());
  const seats =
    state.settings.seatOrder === 'random' ? rng.shuffle(state.seats) : state.seats;
  const seed = seedFrom(rng);
  const game = ctx.game.create(
    seats.map((s) => s.id),
    seed,
  );
  const playing: RoomState = {
    ...state,
    seats,
    seed,
    game,
    intents: [],
    phase: 'playing',
  };
  return changed(state, ctx, { ...playing, turn: turnFor(playing, game, ctx) });
}

function leave(state: RoomState, seat: Seat, ctx: RoomCtx): RoomResult {
  if (state.phase !== 'lobby') {
    return changed(state, ctx, {
      seats: state.seats.map((s) => (s.id === seat.id ? { ...s, connected: false } : s)),
    });
  }
  const seats = state.seats.filter((s) => s.id !== seat.id);
  const nextHost =
    seat.id === state.hostSeatId
      ? ([...seats].sort((a, b) => a.joinedAt - b.joinedAt)[0]?.id ?? '')
      : state.hostSeatId;
  return changed(state, ctx, { seats, hostSeatId: nextHost });
}
