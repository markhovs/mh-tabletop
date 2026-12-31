import { playerRange } from '../game';
import { newId, newSeatSecret } from '../ids';
import { knownOptions, optionsAllowed } from '../options';
import { freeOwl, type Owl, owlFor } from '../owl';
import {
  type ClientMessage,
  type CutShort,
  DEFAULT_SETTINGS,
  type ErrorCode,
  type FinishedGame,
  type RoomSettings,
} from '../protocol';
import { createRng, newSeed, type Rng } from '../rng';
import { LIMITS } from '../text';
import type {
  Outgoing,
  RoomCtx,
  RoomInput,
  RoomMessage,
  RoomResult,
  RoomState,
  SavedRoom,
  Seat,
  Watcher,
} from './types';
import { mayAdmit, stepSeconds, viewsForAll } from './views';

export function createRoom(p: {
  code: string;
  gameId: string;
  hostName: string;
  /** The owl the host chose; without one, their seat's own. */
  hostOwl?: Owl | undefined;
  settings: RoomSettings;
  password?: RoomState['password'];
  now: number;
}): { state: RoomState; hostSeat: Seat } {
  const hostSeat = newSeat(p.hostName, p.hostOwl, [], p.now, null, null);
  return {
    hostSeat,
    state: {
      code: p.code,
      gameId: p.gameId,
      phase: 'lobby',
      gameNumber: 0,
      gameVersion: 1,
      endedBy: null,
      hostSeatId: hostSeat.id,
      ownerSeatId: hostSeat.id,
      hostDeadline: null,
      seats: [hostSeat],
      players: [],
      watchers: [],
      settings: p.settings,
      password: p.password ?? null,
      game: null,
      carried: null,
      scores: [],
      seed: null,
      intents: [],
      turn: null,
      claims: [],
      moves: [],
      createdAt: p.now,
      updatedAt: p.now,
    },
  };
}

/**
 * A saved room as this version needs it, so an update never ends the games
 * that are running. Whatever `RoomState` gains later gets its default here.
 */
export function restoreRoom({ endedByUpdate, ...saved }: SavedRoom): RoomState {
  return {
    ...saved,
    settings: { ...DEFAULT_SETTINGS, ...saved.settings },
    gameNumber: saved.gameNumber ?? (saved.phase === 'lobby' ? 0 : 1),
    gameVersion: saved.gameVersion ?? 1,
    endedBy: saved.endedBy ?? (endedByUpdate === true ? 'update' : null),
    password: saved.password ?? null,
    players: saved.players ?? (saved.game === null ? [] : saved.seats.map((s) => s.id)),
    seats: withOwls(saved.seats),
    watchers: (saved.watchers ?? []).map((watcher) => ({
      next: false,
      owl: null,
      ...watcher,
    })),
    claims: (saved.claims ?? []).map((claim) => ({ name: null, owl: null, ...claim })),
    ownerSeatId: saved.ownerSeatId ?? saved.hostSeatId,
    hostDeadline: saved.hostDeadline ?? null,
    moves: saved.moves ?? [],
    carried: saved.carried ?? null,
    scores: saved.scores ?? [],
  };
}

/** Saved seats as this version keeps them; those from before there were owls get one each, in a colour of its own. */
function withOwls(saved: SavedRoom['seats']): Seat[] {
  const seats: Seat[] = [];
  for (const seat of saved) {
    seats.push({
      open: false,
      stoodIn: false,
      ...seat,
      owl: seat.owl ?? freeOwl(owlFor(seat.id), owlsOf(taken(seats))),
    });
  }
  return seats;
}

/** When the room next needs a `timer` input, for the adapter's alarm. */
export function nextDeadline(state: RoomState): number | null {
  const times = [state.turn?.deadline, state.hostDeadline].filter((t) => t != null);
  return times.length > 0 ? Math.min(...times) : null;
}

/**
 * The room's whole behaviour as one pure step. The adapter feeds it messages,
 * disconnects, and timer alarms, applies `bind`, and delivers `out`. After a
 * `leave` message the adapter closes that connection.
 */
export function reduceRoom(saved: RoomState, input: RoomInput, ctx: RoomCtx): RoomResult {
  const state = underTheseRules(saved, ctx.game);
  switch (input.kind) {
    case 'disconnect': {
      // Someone who waited for a seat may have got one just as their connection
      // was lost, which then still counts as one without a seat.
      const seat = state.seats.find((s) =>
        input.seatId === null ? s.conn === input.conn : s.id === input.seatId,
      );
      if (input.seatId === null && seat === undefined) {
        return withdraw(state, input.conn, ctx);
      }
      // A connection replaced by a newer one may close late; the seat is still here.
      if (seat === undefined || !seat.connected || seat.conn !== input.conn) {
        return { state, out: [] };
      }
      return changed(state, ctx, {
        seats: replaceSeat(state.seats, away(seat, ctx.now)),
      });
    }
    case 'timer':
      return onTimer(state, input.turnKey, ctx);
    case 'password':
      return setPassword(state, input, ctx);
    case 'abandon':
      return desertedFor(state, ctx.now) === null
        ? { state, out: [] }
        : changed(state, ctx, cutShort('absence'));
    case 'msg':
      return onMessage(state, input.conn, input.seatId, input.msg, ctx);
  }
}

/** The rules' version: what a game was started under, or what a new one will be. */
const versionOf = (game: RoomCtx['game']) => game.version ?? 1;

/**
 * A game saved under rules that have changed since can't go on: it ends, and
 * the next one starts under the new rules.
 */
export function underTheseRules(saved: RoomState, game: RoomCtx['game']): RoomState {
  const state = withKnownOptions(saved, game);
  if (state.game === null || state.gameVersion === versionOf(game)) return state;
  return { ...state, ...cutShort('update') };
}

/** Without the options that the game no longer offers: they would keep the settings from changing. */
function withKnownOptions(state: RoomState, game: RoomCtx['game']): RoomState {
  const { settings } = state;
  const options = knownOptions(game.options ?? [], settings.options);
  return options === settings.options
    ? state
    : { ...state, settings: { ...settings, options } };
}

/** Ends the running game with no winner. Nothing of it is kept, so nothing of it is ever shown. */
const cutShort = (endedBy: CutShort) => ({
  phase: 'finished' as const,
  game: null,
  intents: [],
  turn: null,
  endedBy,
});

/** So long nobody may be at the table before anyone may end its game: a break with every phone locked is shorter. */
const DESERTED_MS = 10 * 60_000;

/**
 * For how many ms nobody has been at a table whose game still runs, once that
 * is long enough to end it; `null` before that. Without a way to end it, such a
 * table is stuck when nobody who played has their device any more: only someone
 * at the table can let anyone in.
 */
export function desertedFor(state: RoomState, now: number): number | null {
  if (state.phase !== 'playing' || anyoneHere(state)) return null;
  const since = Math.max(...state.seats.map((s) => s.disconnectedAt ?? now));
  return now - since >= DESERTED_MS ? now - since : null;
}

const MESSAGES: Record<ErrorCode, string> = {
  bad_message: 'That message was not understood.',
  version: 'Please reload: the game has been updated.',
  room_full: 'This room is full.',
  already_started: 'The game has already started.',
  bad_secret: 'This device no longer has a seat here.',
  not_host: 'Only the host can do that.',
  not_ready: 'Not everyone is ready yet.',
  not_your_turn: 'It is not your turn.',
  illegal: 'That move is not allowed.',
  rate_limited: 'Slow down a little.',
  replaced: 'This seat is open somewhere else.',
  not_away: 'That player is at the table.',
  not_admitted: 'The table said not now.',
  removed: 'The host removed you from this table.',
  no_watching: 'This table isn’t open for watching.',
  watchers_full: 'Too many people are watching already.',
  needs_password: 'This table has a password.',
  wrong_password: 'That isn’t the table’s password.',
  too_many_guesses: 'Too many wrong passwords. Try again in ten minutes.',
};

/** The player-facing text for an error code. */
export const errorMessage = (code: ErrorCode): string => MESSAGES[code];

const error = (
  conn: string,
  of: ClientMessage['t'] | null,
  code: ErrorCode,
  message = MESSAGES[code],
): Outgoing => ({
  to: { conn },
  msg: { t: 'error', code, message, of },
});

/** A seat for `name`, with the owl they chose, or the seat's own, in a colour none of `others` has. */
function newSeat(
  name: string,
  owl: Owl | undefined,
  others: readonly Seat[],
  now: number,
  conn: string | null,
  holder: string | null,
): Seat {
  const id = newId('seat');
  return {
    id,
    secret: newSeatSecret(),
    name,
    owl: freeOwl(owl ?? owlFor(id), owlsOf(taken(others))),
    connected: conn !== null,
    conn,
    disconnectedAt: conn === null ? now : null,
    stoodIn: false,
    ready: false,
    joinedAt: now,
    holder,
    open: false,
  };
}

const away = (seat: Seat, now: number): Seat => ({
  ...seat,
  connected: false,
  conn: null,
  disconnectedAt: now,
});

const sitDown = (seat: Seat, conn: string, page: string): Seat => ({
  ...seat,
  connected: true,
  conn,
  disconnectedAt: null,
  stoodIn: false,
  holder: page,
});

/** The seats someone sits in, here or away. */
const taken = (seats: readonly Seat[]) => seats.filter((s) => !s.open);

const owlsOf = (seats: readonly Seat[]) => seats.map((s) => s.owl);

const replaceSeat = (seats: readonly Seat[], seat: Seat) =>
  seats.map((s) => (s.id === seat.id ? seat : s));

/** The earliest-joined player, preferring one who is connected. */
function nextHost(seats: readonly Seat[]): string {
  const byJoin = taken(seats).sort((a, b) => a.joinedAt - b.joinedAt);
  return (byJoin.find((s) => s.connected) ?? byJoin[0])?.id ?? '';
}

/** Compares two strings in time that depends only on their lengths. */
function sameSecret(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function uniqueName(name: string, others: ReadonlyArray<{ name: string }>): string {
  const taken = new Set(others.map((o) => o.name));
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

/** How long a seat nobody is waited for seems to think, so the others can follow, where a game doesn't say. */
const STAND_IN_PACE_MS = 2_000;

/** Whether a player has been away for all the time the table gives them to come back. */
const awayTooLong = (
  { disconnectedAt }: Seat,
  { settings: { disconnectGraceSec } }: RoomState,
  ctx: RoomCtx,
) =>
  disconnectedAt !== null &&
  disconnectGraceSec > 0 &&
  ctx.now >= disconnectedAt + disconnectGraceSec * 1000;

/** When each active seat's automatic move falls due, or `null` if it never does. */
function dueAt(
  state: RoomState,
  seat: Seat,
  startedAt: number,
  ctx: RoomCtx,
): number | null {
  const since = Math.max(seat.disconnectedAt ?? startedAt, startedAt);
  const pace = ctx.game.standInPace?.(state.game) ?? STAND_IN_PACE_MS;
  if (seat.open) return since + pace;
  if (ctx.game.autoMove === undefined) return null;
  const { disconnectGraceSec } = state.settings;
  const clock = stepSeconds(state, ctx);
  const times: number[] = [];
  if (clock > 0) times.push(startedAt + clock * 1000);
  if (!seat.connected && disconnectGraceSec > 0) {
    times.push(since + (seat.stoodIn ? pace : disconnectGraceSec * 1000));
  }
  return times.length > 0 ? Math.min(...times) : null;
}

function activeSeats(state: RoomState, ctx: RoomCtx): Seat[] {
  if (state.game === null) return [];
  const ids = new Set(ctx.game.activePlayers(state.game));
  return state.seats.filter((s) => ids.has(s.id));
}

const anyoneHere = (state: RoomState) => state.seats.some((s) => s.connected);

/**
 * The turn record for the game as it stands. `startedAt` holds while the turn
 * is unchanged, and restarts when the first player returns to an empty table.
 * While nobody is connected nothing falls due: the game waits for its players.
 */
function scheduleTurn(
  state: RoomState,
  prev: RoomState,
  ctx: RoomCtx,
): RoomState['turn'] {
  if (state.phase !== 'playing' || state.game === null) return null;
  const key = ctx.game.turnKey(state.game);
  const startedAt =
    prev.turn?.key === key && anyoneHere(prev) ? prev.turn.startedAt : ctx.now;
  if (!anyoneHere(state)) return { key, startedAt, deadline: null };
  const due = activeSeats(state, ctx)
    .map((seat) => dueAt(state, seat, startedAt, ctx))
    .filter((t): t is number => t !== null);
  return { key, startedAt, deadline: due.length > 0 ? Math.min(...due) : null };
}

/** A host who is away this long is stood in for. */
const HOST_GRACE_MS = 60_000;

/**
 * Who is host as things stand. The owner is, whenever they are here; after a
 * while away the player here longest stands in, until the owner is back. With
 * nobody here there is nobody to hand the role to, so it stays where it is.
 */
function settleHost(
  state: RoomState,
  ctx: RoomCtx,
): Pick<RoomState, 'hostSeatId' | 'hostDeadline'> {
  const owner = state.seats.find((s) => s.id === state.ownerSeatId);
  if (owner?.connected === true) return { hostSeatId: owner.id, hostDeadline: null };
  if (!anyoneHere(state)) return { hostSeatId: state.hostSeatId, hostDeadline: null };
  const due = (owner?.disconnectedAt ?? ctx.now) + HOST_GRACE_MS;
  if (owner !== undefined && ctx.now < due) {
    return { hostSeatId: owner.id, hostDeadline: due };
  }
  const standIn = state.seats.find((s) => s.id === state.hostSeatId);
  return {
    hostSeatId: standIn?.connected === true ? standIn.id : nextHost(state.seats),
    hostDeadline: null,
  };
}

/**
 * Applies a patch, seats who waited for the game to end, settles who is host,
 * reschedules the turn, and sends every connected seat its view.
 */
function changed(state: RoomState, ctx: RoomCtx, patch: Partial<RoomState>): RoomResult {
  const next: RoomState = { ...state, ...patch, updatedAt: ctx.now };
  const newcomers = seatWaiting(next, ctx);
  Object.assign(next, settleHost(next, ctx));
  next.turn = scheduleTurn(next, state, ctx);
  const out = viewsForAll(next, ctx);
  if (newcomers.length === 0) return { state: next, out };
  return {
    state: next,
    out: [...newcomers.map(({ conn, seat }) => welcoming(conn, seat)), ...out],
    seated: newcomers.map(({ conn, seat }) => ({ conn, seatId: seat.id })),
  };
}

/**
 * Between games, moves the watchers who want to play to seats of their own, in
 * the order they came, while there are any. Whoever finds none keeps waiting.
 */
function seatWaiting(next: RoomState, ctx: RoomCtx): Array<{ conn: string; seat: Seat }> {
  if (next.phase === 'playing') return [];
  const { max } = playerRange(ctx.game, next.settings.options);
  const newcomers: Array<{ conn: string; seat: Seat }> = [];
  for (const watcher of next.watchers.filter((w) => w.next)) {
    if (taken(next.seats).length >= max) break;
    const { conn, page } = watcher;
    next.watchers = next.watchers.filter((w) => w !== watcher);
    const name = uniqueName(watcher.name, [...taken(next.seats), ...next.watchers]);
    const seat = newSeat(name, watcher.owl ?? undefined, next.seats, ctx.now, conn, page);
    next.seats = [...next.seats, seat];
    newcomers.push({ conn, seat });
  }
  return newcomers;
}

function onMessage(
  state: RoomState,
  conn: string,
  seatId: string | null,
  msg: RoomMessage,
  ctx: RoomCtx,
): RoomResult {
  const refuse = (code: ErrorCode, message?: string): RoomResult => ({
    state,
    out: [error(conn, msg.t, code, message)],
  });

  if (msg.t === 'join' || msg.t === 'rejoin') {
    if (seatId !== null) return refuse(msg.t === 'rejoin' ? 'bad_secret' : 'bad_message');
    return msg.t === 'join'
      ? join(state, conn, msg.page, msg.name, msg.owl, ctx)
      : rejoin(state, conn, msg, ctx);
  }

  if (msg.t === 'claim') {
    if (seatId !== null) return refuse('bad_message');
    return claim(state, conn, msg, ctx, refuse);
  }

  if (msg.t === 'watch') {
    if (seatId !== null) return refuse('bad_message');
    return watch(state, conn, msg, ctx, refuse);
  }

  const watcher =
    seatId === null ? state.watchers.find((w) => w.conn === conn) : undefined;
  if (watcher !== undefined) {
    if (msg.t === 'chat') {
      return say(state, { ...watcher, watching: true }, msg.text, ctx);
    }
    if (msg.t === 'leave') return withdraw(state, conn, ctx);
    if (msg.t === 'next') {
      return changed(state, ctx, {
        watchers: state.watchers.map((w) =>
          w === watcher ? { ...w, next: msg.join } : w,
        ),
      });
    }
  }

  // Only the seat's current connection speaks for it; a replaced one is out.
  const seat = state.seats.find((s) => s.id === seatId && s.conn === conn);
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
    case 'owl': {
      if (state.phase !== 'lobby') return refuse('already_started');
      const others = taken(state.seats).filter((s) => s.id !== seat.id);
      return changed(state, ctx, {
        seats: replaceSeat(state.seats, {
          ...seat,
          owl: freeOwl(msg.owl, owlsOf(others)),
        }),
      });
    }
    case 'settings':
      if (!isHost) return refuse('not_host');
      if (state.phase === 'playing') return refuse('already_started');
      if (msg.settings.turnTimerSec > 0 && ctx.game.autoMove === undefined) {
        return refuse('illegal', 'This game has no turn timer.');
      }
      if (!optionsAllowed(ctx.game.options ?? [], msg.settings.options)) {
        return refuse('illegal', 'This game doesn’t have that option.');
      }
      if (taken(state.seats).length > playerRange(ctx.game, msg.settings.options).max) {
        return refuse('illegal', 'There are too many players at the table for that.');
      }
      return applySettings(state, msg.settings, ctx);
    case 'start': {
      if (!isHost) return refuse('not_host');
      if (state.phase !== 'lobby') return refuse('already_started');
      const few = tooFew(state, ctx);
      if (few !== null) return refuse('not_ready', few);
      if (state.seats.some((s) => !s.ready)) return refuse('not_ready');
      return startGame(state, ctx);
    }
    case 'rematch': {
      if (!isHost) return refuse('not_host');
      if (state.phase !== 'finished')
        return refuse('illegal', 'The game is not over yet.');
      const few = tooFew(state, ctx);
      if (few !== null) return refuse('not_ready', few);
      return startGame(state, ctx);
    }
    case 'intent':
      return play(state, seat.id, msg.intent, ctx, refuse);
    case 'chat':
      return say(state, { ...seat, watching: false }, msg.text, ctx);
    case 'signal':
      return passOn(state, seat.id, msg.signal, ctx);
    case 'remove':
      if (!isHost) return refuse('not_host');
      if (msg.id === seat.id) return refuse('illegal', 'You can leave instead.');
      return remove(state, seat, msg.id, ctx);
    case 'admit':
      return admit(state, seat, msg, ctx, refuse);
    case 'next':
      return refuse('bad_message');
    case 'leave':
      return leave(state, seat, ctx);
  }
}

/** Why a game can't begin with the players seated, if there are too few. */
function tooFew(state: RoomState, ctx: RoomCtx): string | null {
  const { min } = playerRange(ctx.game, state.settings.options);
  return taken(state.seats).length < min
    ? `This game needs at least ${min} players.`
    : null;
}

function join(
  state: RoomState,
  conn: string,
  page: string,
  name: string,
  owl: Owl | undefined,
  ctx: RoomCtx,
): RoomResult {
  // This page got a seat already, and only missed the answer.
  const own = state.seats.find((s) => s.holder === page);
  if (own !== undefined) return resume(state, own, conn, page, ctx);
  if (state.phase === 'playing')
    return { state, out: [error(conn, 'join', 'already_started')] };
  if (taken(state.seats).length >= playerRange(ctx.game, state.settings.options).max)
    return { state, out: [error(conn, 'join', 'room_full')] };
  // Whoever asked for another seat, or watched, has this one now.
  const watchers = state.watchers.filter((w) => w.conn !== conn && w.page !== page);
  const seat = newSeat(
    // Whoever left after the game may come back under the name they had.
    uniqueName(name, [...taken(state.seats), ...watchers]),
    owl,
    state.seats,
    ctx.now,
    conn,
    page,
  );
  // Everyone left before anyone else came: the newcomer runs the room.
  const owned = state.seats.some((s) => s.id === state.ownerSeatId);
  return welcome(
    changed(state, ctx, {
      seats: [...state.seats, seat],
      ownerSeatId: owned ? state.ownerSeatId : seat.id,
      claims: state.claims.filter((c) => c.conn !== conn),
      watchers,
    }),
    conn,
    seat,
  );
}

function rejoin(
  state: RoomState,
  conn: string,
  { seatSecret, page, takeover }: Extract<ClientMessage, { t: 'rejoin' }>,
  ctx: RoomCtx,
): RoomResult {
  // Check every seat so the time taken does not reveal which one matched.
  let found: Seat | undefined;
  for (const seat of state.seats) if (sameSecret(seat.secret, seatSecret)) found = seat;
  if (found === undefined) return { state, out: [error(conn, 'rejoin', 'bad_secret')] };
  const seat = found;
  // The seat moved to another page that is still here: a page coming back by
  // itself (from the background, say) must not take it back unasked.
  if (takeover !== true && seat.connected && seat.holder !== page) {
    return { state, out: [error(conn, 'rejoin', 'replaced')], drop: [conn] };
  }
  return resume(state, seat, conn, page, ctx);
}

/** Moves a seat to the connection its player came back on, closing the one before. */
function resume(
  state: RoomState,
  seat: Seat,
  conn: string,
  page: string,
  ctx: RoomCtx,
): RoomResult {
  const taken = sitDown(seat, conn, page);
  const result = welcome(seated(state, ctx, taken), conn, taken);
  return seat.connected && seat.conn !== null && seat.conn !== conn
    ? { ...result, drop: [seat.conn] }
    : result;
}

/** A player is back in their seat: whoever else asked for it is told so. */
function seated(state: RoomState, ctx: RoomCtx, seat: Seat): RoomResult {
  const late = state.claims.filter((c) => c.seatId === seat.id && c.conn !== seat.conn);
  const result = changed(state, ctx, {
    seats: replaceSeat(state.seats, seat),
    claims: state.claims.filter((c) => c.seatId !== seat.id && c.conn !== seat.conn),
    watchers: state.watchers.filter(
      (w) => w.conn !== seat.conn && w.page !== seat.holder,
    ),
  });
  return {
    ...result,
    out: [...result.out, ...late.map((c) => error(c.conn, 'claim', 'not_away'))],
  };
}

/** Moves a room remembers, for those who were offline when they happened. */
const MAX_MOVES = 10;

/** Claims open at once: more than a table needs, too few to bury it. */
const MAX_CLAIMS = 4;

const SEAT_GONE = 'That seat is gone.';

function claim(
  state: RoomState,
  conn: string,
  { seatId, page, name, owl }: Extract<ClientMessage, { t: 'claim' }>,
  ctx: RoomCtx,
  refuse: (code: ErrorCode, message?: string) => RoomResult,
): RoomResult {
  const seat = state.seats.find((s) => s.id === seatId);
  if (seat === undefined) return refuse('not_away', SEAT_GONE);
  // The page that holds the seat already, so the table has answered: the answer
  // got lost with its connection. Nobody else knows a page's id.
  if (seat.holder === page) return resume(state, seat, conn, page, ctx);
  if (seat.connected) return refuse('not_away');
  if (seat.open && name === undefined) return refuse('bad_message');
  const others = state.claims.filter((c) => c.conn !== conn && c.page !== page);
  if (others.length >= MAX_CLAIMS) {
    return refuse('rate_limited', 'Others are asking already. Try again in a moment.');
  }
  return changed(state, ctx, {
    watchers: state.watchers.filter((w) => w.conn !== conn),
    claims: [
      ...others,
      {
        id: newId('claim'),
        seatId,
        conn,
        page,
        name: seat.open ? (name ?? null) : null,
        owl: seat.open ? (owl ?? null) : null,
      },
    ],
  });
}

/**
 * The seats once someone gave theirs up, or lost it. The seat of someone in
 * the game stays, open, so the game goes on and its result can still name
 * everyone; the next game starts without it.
 */
const without = (state: RoomState, seat: Seat, now: number): Seat[] =>
  state.players.includes(seat.id)
    ? replaceSeat(state.seats, {
        ...away(seat, now),
        open: true,
        secret: newSeatSecret(),
        holder: null,
      })
    : state.seats.filter((s) => s.id !== seat.id);

/** The host takes a player's seat, or a watcher's place, away. */
function remove(state: RoomState, by: Seat, id: string, ctx: RoomCtx): RoomResult {
  const watcher = state.watchers.find((w) => w.id === id);
  if (watcher !== undefined) {
    const watchers = state.watchers.filter((w) => w !== watcher);
    return dismiss(changed(state, ctx, { watchers }), [watcher], 'removed');
  }
  const seat = state.seats.find((s) => s.id === id);
  if (seat === undefined || seat.open) return { state, out: [] };
  const asking = state.claims.filter((c) => c.seatId === id);
  const result = changed(state, ctx, {
    seats: without(state, seat, ctx.now),
    ownerSeatId: state.ownerSeatId === id ? by.id : state.ownerSeatId,
    claims: state.claims.filter((c) => c.seatId !== id),
  });
  return {
    ...result,
    out: [
      ...(seat.conn === null ? [] : [error(seat.conn, null, 'removed')]),
      ...asking.map((c) =>
        error(c.conn, 'claim', 'not_away', 'That player is no longer at this table.'),
      ),
      ...result.out,
    ],
    ...(seat.conn === null ? {} : { drop: [seat.conn] }),
  };
}

/** Someone without a seat went away: whatever they asked for, or watched, ends. */
function withdraw(state: RoomState, conn: string, ctx: RoomCtx): RoomResult {
  const claims = state.claims.filter((c) => c.conn !== conn);
  const watchers = state.watchers.filter((w) => w.conn !== conn);
  if (
    claims.length === state.claims.length &&
    watchers.length === state.watchers.length
  ) {
    return { state, out: [] };
  }
  return changed(state, ctx, { claims, watchers });
}

/** People who can watch one table at a time. */
export const MAX_WATCHERS = 8;

/** Gives a connection without a seat a place among the watchers, one per page. */
function watch(
  state: RoomState,
  conn: string,
  { page, name, owl, next }: Extract<ClientMessage, { t: 'watch' }>,
  ctx: RoomCtx,
  refuse: (code: ErrorCode, message?: string) => RoomResult,
): RoomResult {
  // Given a seat as the game ended, but their connection was lost before they heard.
  const own = next === true ? state.seats.find((s) => s.holder === page) : undefined;
  if (own !== undefined) return resume(state, own, conn, page, ctx);
  if (!state.settings.watching) return refuse('no_watching');
  const mine = (w: Watcher) => w.conn === conn || w.page === page;
  const others = state.watchers.filter((w) => !mine(w));
  if (others.length >= MAX_WATCHERS) return refuse('watchers_full');
  const watcher = {
    id: newId('watcher'),
    name: uniqueName(name, [...state.seats, ...others]),
    conn,
    page,
    owl: owl ?? null,
    next: next === true,
  };
  const stale = state.watchers.filter((w) => mine(w) && w.conn !== conn);
  return {
    ...changed(state, ctx, {
      watchers: [...others, watcher],
      claims: state.claims.filter((c) => c.conn !== conn),
    }),
    ...(stale.length > 0 ? { drop: stale.map((w) => w.conn) } : {}),
  };
}

/** Sends watchers away, telling each why. */
function dismiss(
  result: RoomResult,
  watchers: readonly Watcher[],
  why: ErrorCode,
): RoomResult {
  return {
    ...result,
    out: [...watchers.map((w) => error(w.conn, null, why)), ...result.out],
    drop: watchers.map((w) => w.conn),
  };
}

/** The host's new settings, which apply from the next game on. */
function applySettings(
  state: RoomState,
  settings: RoomSettings,
  ctx: RoomCtx,
): RoomResult {
  const result = changed(state, ctx, {
    settings,
    // In the lobby everyone agreed to the old settings, not these.
    seats:
      state.phase === 'lobby'
        ? state.seats.map((s) => ({ ...s, ready: false }))
        : state.seats,
    watchers: settings.watching ? state.watchers : [],
  });
  return settings.watching || state.watchers.length === 0
    ? result
    : dismiss(result, state.watchers, 'no_watching');
}

/** Sets, changes or removes the table's password, for whoever comes in from now on. */
function setPassword(
  state: RoomState,
  { conn, seatId, password }: Extract<RoomInput, { kind: 'password' }>,
  ctx: RoomCtx,
): RoomResult {
  const refuse = (code: ErrorCode) => ({ state, out: [error(conn, 'password', code)] });
  const seat = state.seats.find((s) => s.id === seatId && s.conn === conn);
  if (seat === undefined) return refuse('bad_message');
  if (seat.id !== state.hostSeatId) return refuse('not_host');
  if (state.phase === 'playing') return refuse('already_started');
  return changed(state, ctx, { password });
}

/** Passes on something said, by a player or a watcher, to everyone. */
function say(
  state: RoomState,
  by: { id: string; name: string; watching: boolean },
  text: string,
  ctx: RoomCtx,
): RoomResult {
  const { id: from, name, watching } = by;
  const line = { id: newId('chat'), from, name, watching, text, at: ctx.now };
  return { state, out: [{ to: 'all', msg: { t: 'chat', ...line } }] };
}

/**
 * Shows everyone what a player signals. One that can't be passed on, as when the
 * game has just ended, is not worth a word.
 */
function passOn(
  state: RoomState,
  from: string,
  given: unknown,
  ctx: RoomCtx,
): RoomResult {
  const plays = state.phase === 'playing' && state.players.includes(from);
  const signal = plays ? ctx.game.signalSchema?.safeParse(given) : undefined;
  return {
    state,
    out: signal?.success
      ? [{ to: 'all', msg: { t: 'signal', from, signal: signal.data } }]
      : [],
  };
}

/** The table's answer to a claim. One that has ended in the meantime needs none. */
function admit(
  state: RoomState,
  by: Seat,
  msg: Extract<ClientMessage, { t: 'admit' }>,
  ctx: RoomCtx,
  refuse: (code: ErrorCode, message?: string) => RoomResult,
): RoomResult {
  const asked = state.claims.find((c) => c.id === msg.claim);
  const seat = state.seats.find((s) => s.id === asked?.seatId);
  if (asked === undefined || seat === undefined) return { state, out: [] };
  if (!mayAdmit(state, by.id, asked)) return refuse('not_host');
  const turnDown = (code: ErrorCode): RoomResult => {
    const result = withdraw(state, asked.conn, ctx);
    return { ...result, out: [...result.out, error(asked.conn, 'claim', code)] };
  };
  if (!msg.allow) return turnDown('not_admitted');
  // Others may have sat down since the seat was emptied.
  if (
    seat.open &&
    taken(state.seats).length >= playerRange(ctx.game, state.settings.options).max
  ) {
    return turnDown('room_full');
  }
  // A new secret: the device the seat was on before can't take it back.
  const moved = {
    ...sitDown(seat, asked.conn, asked.page),
    secret: newSeatSecret(),
  };
  if (seat.open) {
    const others = [
      ...state.seats.filter((s) => s.id !== seat.id),
      ...state.watchers.filter((w) => w.page !== asked.page),
    ];
    const newcomer = {
      ...moved,
      open: false,
      name: uniqueName(asked.name ?? seat.name, others),
      owl: freeOwl(
        asked.owl ?? seat.owl,
        owlsOf(taken(state.seats.filter((s) => s.id !== seat.id))),
      ),
      joinedAt: ctx.now,
    };
    const told = { ...state, scores: withoutSeat(state.scores, seat.id) };
    return welcome(seated(told, ctx, newcomer), asked.conn, newcomer);
  }
  const moves = [...state.moves, { id: newId('move'), name: seat.name, by: by.name }];
  const told = { ...state, moves: moves.slice(-MAX_MOVES) };
  return welcome(seated(told, ctx, moved), asked.conn, moved);
}

/** The score as it was, but no longer of a seat: whoever sat there played those games, not who comes now. */
function withoutSeat(scores: FinishedGame[], seatId: string): FinishedGame[] {
  // What a game remembers may name seats anywhere, also as keys.
  const all = JSON.stringify(scores);
  return JSON.parse(
    all.replaceAll(JSON.stringify(seatId), JSON.stringify(newId('left'))),
  );
}

function welcome(result: RoomResult, conn: string, seat: Seat): RoomResult {
  return {
    ...result,
    bind: { conn, seatId: seat.id },
    out: [welcoming(conn, seat), ...result.out],
  };
}

/** Tells a connection which seat is theirs, and the secret that proves it. */
const welcoming = (conn: string, seat: Seat): Outgoing => ({
  to: { conn },
  msg: { t: 'welcome', seatId: seat.id, seatSecret: seat.secret },
});

/** Starts a game, the first or the next, with everyone who has a seat now. */
function startGame(state: RoomState, ctx: RoomCtx): RoomResult {
  const rng = ctx.rng ?? createRng(newSeed());
  const here = taken(state.seats);
  const seats = state.settings.seatOrder === 'random' ? rng.shuffle(here) : here;
  const players = seats.map((s) => s.id);
  const seed = seedFrom(rng);
  const { game: last, carried: before } = state;
  const carried = last === null ? before : (ctx.game.carryOver?.(last, before) ?? before);
  const game = ctx.game.create(
    players,
    seed,
    state.settings.options,
    carried,
    state.hostSeatId,
  );
  // Whoever still waits for a seat that isn't in this game waits for nothing.
  const inVain = state.claims.filter((c) => !players.includes(c.seatId));
  const result = changed(state, ctx, {
    seats,
    claims: state.claims.filter((c) => players.includes(c.seatId)),
    players,
    seed,
    game,
    carried,
    intents: [],
    phase: 'playing',
    gameNumber: state.gameNumber + 1,
    gameVersion: versionOf(ctx.game),
    endedBy: null,
    turn: null,
  });
  const refusals = inVain.map((c) => error(c.conn, 'claim', 'not_away', SEAT_GONE));
  return { ...result, out: [...refusals, ...result.out] };
}

/** Applies one intent; the game's own rules decide whether it is legal. */
function applyIntent(state: RoomState, seatId: string, intent: unknown, ctx: RoomCtx) {
  const parsed = ctx.game.intentSchema.safeParse(intent);
  if (!parsed.success) return { ok: false as const, code: 'illegal' as const };
  const applied = ctx.game.apply(state.game, seatId, parsed.data);
  if (!applied.ok) {
    return {
      ok: false as const,
      code: 'illegal' as const,
      message: applied.error.message,
    };
  }
  const game = applied.state;
  const result = ctx.game.result(game);
  return {
    ok: true as const,
    patch: {
      game,
      intents: [...state.intents, { seatId, intent: parsed.data }],
      ...(result === null
        ? {}
        : {
            phase: 'finished' as const,
            scores: [...state.scores, finished(state, game, result.winners, ctx)].slice(
              -MAX_SCORES,
            ),
          }),
    },
  };
}

/** How many finished games a table keeps for its score, the latest. */
export const MAX_SCORES = 100;

/** The record of a game that just ended, for the score. */
function finished(
  state: RoomState,
  game: unknown,
  winners: string[],
  ctx: RoomCtx,
): FinishedGame {
  const nameOf = (id: string) => state.seats.find((s) => s.id === id)?.name ?? '';
  return {
    number: state.gameNumber,
    players: state.players.map((id) => ({ id, name: nameOf(id) })),
    winners,
    summary: ctx.game.summarize?.(game) ?? null,
  };
}

function play(
  state: RoomState,
  seatId: string,
  intent: unknown,
  ctx: RoomCtx,
  refuse: (code: ErrorCode, message?: string) => RoomResult,
): RoomResult {
  if (state.phase !== 'playing' || state.game === null) {
    return refuse('illegal', 'No game is in progress.');
  }
  const { game } = ctx;
  const may = [
    ...game.activePlayers(state.game),
    ...(game.optionalPlayers?.(state.game) ?? []),
  ];
  if (!may.includes(seatId)) return refuse('not_your_turn');
  const result = applyIntent(state, seatId, intent, ctx);
  if (!result.ok) return refuse(result.code, result.message);
  return changed(state, ctx, result.patch);
}

/** The alarm rang: for the turn, for a host who is still away, or for nothing any more. */
function onTimer(state: RoomState, turnKey: string | null, ctx: RoomCtx): RoomResult {
  const result = moveForTheLate(state, turnKey, ctx);
  const { hostDeadline } = state;
  return result.state === state && hostDeadline !== null && ctx.now >= hostDeadline
    ? changed(state, ctx, {})
    : result;
}

/** Moves for every active seat whose automatic move is due, if the alarm is for this turn. */
function moveForTheLate(
  state: RoomState,
  turnKey: string | null,
  ctx: RoomCtx,
): RoomResult {
  const turn = state.turn;
  const { autoMove } = ctx.game;
  if (turn === null || turn.key !== turnKey) return { state, out: [] };
  if (turn.deadline === null || ctx.now < turn.deadline) return { state, out: [] };

  let next = state;
  for (const seat of activeSeats(state, ctx)) {
    const due = dueAt(state, seat, turn.startedAt, ctx);
    if (due === null || ctx.now < due || next.game === null || next.phase !== 'playing') {
      continue;
    }
    // The game's own choice first, then its first legal move.
    const candidates = [
      ...(autoMove === undefined ? [] : [autoMove(next.game, seat.id)]),
      ...ctx.game.legalIntents(next.game, seat.id).slice(0, 1),
    ];
    for (const intent of candidates) {
      const result = applyIntent(next, seat.id, intent, ctx);
      if (result.ok) {
        next = { ...next, ...result.patch };
        if (awayTooLong(seat, state, ctx)) {
          next.seats = next.seats.map((s) =>
            s.id === seat.id ? { ...s, stoodIn: true } : s,
          );
        }
        break;
      }
    }
  }
  if (next !== state) return changed(next, ctx, {});
  // Nothing could be played: stop the alarm rather than ring it forever.
  return { state: { ...state, turn: { ...turn, deadline: null } }, out: [] };
}

/**
 * Mid-game a seat that leaves is kept, so the game can go on and they can come
 * back. In the lobby or after the game it is removed. An owner who leaves gives
 * the host role away for good, so the table doesn't wait for them.
 */
function leave(state: RoomState, seat: Seat, ctx: RoomCtx): RoomResult {
  if (state.phase === 'playing') {
    const seats = replaceSeat(state.seats, away(seat, ctx.now));
    const heir = seat.id === state.ownerSeatId && seats.some((s) => s.connected);
    return changed(state, ctx, {
      seats,
      ownerSeatId: heir ? nextHost(seats) : state.ownerSeatId,
    });
  }
  const seats = without(state, seat, ctx.now);
  const ownerSeatId = seat.id === state.ownerSeatId ? nextHost(seats) : state.ownerSeatId;
  return changed(state, ctx, { seats, ownerSeatId });
}
