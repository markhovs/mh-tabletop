import { z } from 'zod';

import { type Owl, zOwl } from './owl';
import { zChat, zName, zPassword } from './text';

export const PROTOCOL_VERSION = 3;

/** The longest raw message a room will read; anything larger is refused unparsed. */
export const MAX_MESSAGE_LENGTH = 16_384;

export const TURN_TIMERS = [0, 30, 60, 120] as const;
export const DISCONNECT_GRACE = [0, 60, 180] as const;

const oneOf = <const T extends readonly [number, ...number[]]>(values: T) =>
  z.union(
    values.map((value) => z.literal(value)) as unknown as [z.ZodLiteral<T[number]>],
  );

/** The game's own options; the room checks them against what the game offers. */
const zOptions = z
  .record(z.string().max(40), z.union([z.string().max(40), z.number(), z.boolean()]))
  .refine((options) => Object.keys(options).length <= 20);

export const zRoomSettings = z.strictObject({
  /** Seconds per turn; 0 turns the timer off. */
  turnTimerSec: oneOf(TURN_TIMERS),
  /** Seconds a disconnected player's turn waits before it is auto-played; 0 waits forever. */
  disconnectGraceSec: oneOf(DISCONNECT_GRACE),
  seatOrder: z.enum(['joined', 'random']),
  /** Whether people without a seat may watch. */
  watching: z.boolean(),
  options: zOptions,
});
export type RoomSettings = z.infer<typeof zRoomSettings>;

export const DEFAULT_SETTINGS: RoomSettings = {
  turnTimerSec: 0,
  disconnectGraceSec: 60,
  seatOrder: 'joined',
  watching: true,
  options: {},
};

const zVersion = z.number().int().positive();
const zSeatSecret = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
/** Names one page (one browser tab) for the life of the tab, across reloads. */
const zPage = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

/** A public id, such as a seat's. */
const zId = z.string().max(64);

/** As typed: one that doesn't fit the rules is simply not the table's password. */
const zGiven = z.string().max(256).optional();

export const zClientMessage = z.discriminatedUnion('t', [
  z.strictObject({
    t: z.literal('join'),
    v: zVersion,
    page: zPage,
    name: zName,
    /** The owl they chose; without one, their seat's own. */
    owl: zOwl.optional(),
    password: zGiven,
  }),
  z.strictObject({
    t: z.literal('rejoin'),
    v: zVersion,
    page: zPage,
    seatSecret: zSeatSecret,
    /**
     * Take the seat even from another page that is still connected: a page
     * opened on purpose, or "Use it here". Without it, a page whose seat has
     * moved to another connected page is refused.
     */
    takeover: z.literal(true).optional(),
  }),
  /**
   * Ask for the seat of a player who is away, from a page that can't prove it
   * owns it: another device, another browser, or someone new for a seat that
   * was emptied. Someone at the table answers.
   */
  z.strictObject({
    t: z.literal('claim'),
    v: zVersion,
    page: zPage,
    seatId: zId,
    /** Who is asking, for a seat that nobody sits in any more. */
    name: zName.optional(),
    owl: zOwl.optional(),
    password: zGiven,
  }),
  z.strictObject({ t: z.literal('admit'), claim: zId, allow: z.boolean() }),
  /** Follow the table without a seat. */
  z.strictObject({
    t: z.literal('watch'),
    v: zVersion,
    page: zPage,
    name: zName,
    /** The owl they would sit down with. */
    owl: zOwl.optional(),
    /** Said before the connection was lost: they want to play the next game. */
    next: z.literal(true).optional(),
    password: zGiven,
  }),
  /** A watcher wants a seat as soon as no game runs, or no longer does. */
  z.strictObject({ t: z.literal('next'), join: z.boolean() }),
  /** Take someone's seat, or a watcher's place, away. */
  z.strictObject({ t: z.literal('remove'), id: zId }),
  z.strictObject({ t: z.literal('ready'), ready: z.boolean() }),
  /** Another owl for your own seat, in the lobby. */
  z.strictObject({ t: z.literal('owl'), owl: zOwl }),
  z.strictObject({ t: z.literal('settings'), settings: zRoomSettings }),
  /** Ask newcomers for a password from now on, or with `null`, for none. */
  z.strictObject({ t: z.literal('password'), password: zPassword.nullable() }),
  z.strictObject({ t: z.literal('start') }),
  // Checked against the game's own schema by the room.
  z.strictObject({ t: z.literal('intent'), intent: z.unknown() }),
  z.strictObject({ t: z.literal('chat'), text: zChat }),
  /** Something fleeting for the whole table; checked against the game's own schema. */
  z.strictObject({ t: z.literal('signal'), signal: z.unknown() }),
  z.strictObject({ t: z.literal('rematch') }),
  z.strictObject({ t: z.literal('leave') }),
]);
export type ClientMessage = z.infer<typeof zClientMessage>;

export type ErrorCode =
  | 'bad_message'
  | 'version'
  | 'room_full'
  | 'already_started'
  | 'bad_secret'
  | 'not_host'
  | 'not_ready'
  | 'not_your_turn'
  | 'illegal'
  | 'rate_limited'
  | 'replaced'
  | 'not_away'
  | 'not_admitted'
  | 'removed'
  | 'no_watching'
  | 'watchers_full'
  | 'needs_password'
  | 'wrong_password'
  | 'too_many_guesses';

export type Phase = 'lobby' | 'playing' | 'finished';

/** Why a game ended before its time: an update changed its rules, or everyone had left. */
export type CutShort = 'update' | 'absence';

/** A seat that moved to another device: whose it is, and who allowed it. */
export interface Move {
  id: string;
  name: string;
  by: string;
}

/** A game played to the end at a table, for the score. */
export interface FinishedGame {
  /** Which game it was at this table, as `gameNumber` counted it. */
  number: number;
  /** Who played it, under the names they had then. */
  players: Array<{ id: string; name: string }>;
  winners: string[];
  /** What the game itself remembers of it, or `null`; see `GameModule.summarize`. */
  summary: unknown;
}

/** What one seat sees of a room. It never carries any seat's secret. */
export interface RoomView<V> {
  code: string;
  gameId: string;
  phase: Phase;
  /** Which game this is at this table: 0 before the first, and one more for every rematch. */
  gameNumber: number;
  /** What cut the last game short, if anything did. */
  endedBy: CutShort | null;
  /** The viewer's seat, or `null` for a watcher. */
  you: string | null;
  /** The viewer's place among the watchers, or `null` for a player. */
  watcher: string | null;
  hostSeatId: string;
  seats: Array<{
    id: string;
    name: string;
    /** Theirs alone at this table: no two seats share a colour. */
    owl: Owl;
    connected: boolean;
    ready: boolean;
    /** Nobody sits here any more: the host removed the player, and the game moves for the seat. */
    open: boolean;
  }>;
  /** People following the table without a seat. */
  watchers: Array<{
    id: string;
    name: string;
    /** They get a seat, if one is free, as soon as the game is over. */
    next: boolean;
  }>;
  /**
   * The seats the current game is played with, empty before the first. Someone
   * who sat down after a game has a seat but no part in it.
   */
  players: string[];
  settings: RoomSettings;
  /** Newcomers need the table's password. */
  password: boolean;
  /** Who is waited for, until when if a clock runs, and how many seconds that clock had. */
  turn: {
    activeSeatIds: string[];
    deadline: number | null;
    seconds: number | null;
  } | null;
  game: V | null;
  result: { winners: string[] } | null;
  /** The games finished at this table, oldest first; empty while one is being played. */
  scores: FinishedGame[];
  /**
   * People asking for the seat of a player who is away, for the viewer to
   * answer with `admit`: the host, or anyone here while the host is away.
   */
  claims: Array<{
    id: string;
    seatId: string;
    /** Who wants to take an open seat; `null` for its own player on another device. */
    name: string | null;
  }>;
  /**
   * The latest seats that moved to another device, oldest first. Everyone sees
   * them, because whoever allows a move could be the one who asked for it.
   */
  moves: Move[];
}

/** Something said at the table. It names its author, who may be gone by the time it is read. */
export interface ChatLine {
  id: string;
  /** The seat or watcher that said it. */
  from: string;
  name: string;
  /** Said by a watcher, not a player. */
  watching: boolean;
  text: string;
  at: number;
}

export interface ChatMessage extends ChatLine {
  t: 'chat';
}

export type ServerMessage =
  /**
   * The first thing a room says on every connection: which deploy answers. A page
   * that reached another one before was built for it, and must reload.
   */
  | { t: 'hello'; version: string }
  | { t: 'welcome'; seatId: string; seatSecret: string }
  /** `now` is the server's clock when the view was sent, so clients can correct their own. */
  | { t: 'room'; view: RoomView<unknown>; now: number }
  | ChatMessage
  /** What was said before, for someone who just came in or came back. */
  | { t: 'chat_log'; lines: ChatLine[] }
  /** What a player signals to everyone, themselves included. Nobody gets it later. */
  | { t: 'signal'; from: string; signal: unknown }
  /** `of` is the type of the message refused, or `null` when it could not be read. */
  | { t: 'error'; code: ErrorCode; message: string; of: ClientMessage['t'] | null };

export type ParseResult =
  | { ok: true; msg: ClientMessage }
  | {
      ok: false;
      code: 'bad_message' | 'version';
      /** The kind of message turned down, when it could be told. */
      of: ClientMessage['t'] | null;
    };

const KINDS: ReadonlySet<string> = new Set<ClientMessage['t']>(
  zClientMessage.options.map((option) => option.shape.t.value),
);

/** The kind a message says it is, read from its start, so an oversized one costs nothing. */
function kindOf(raw: string): ClientMessage['t'] | null {
  const kind = /^\{"t":"([a-z]+)"/.exec(raw.slice(0, 40))?.[1] ?? '';
  return isKind(kind) ? kind : null;
}

const isKind = (kind: string): kind is ClientMessage['t'] => KINDS.has(kind);

/** Parses and validates one raw client message. Never throws. */
export function parseClientMessage(raw: string): ParseResult {
  const bad = { ok: false, code: 'bad_message', of: kindOf(raw) } as const;
  if (raw.length > MAX_MESSAGE_LENGTH) return bad;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return bad;
  }
  const parsed = zClientMessage.safeParse(data);
  if (!parsed.success) return bad;
  const msg = parsed.data;
  if ('v' in msg && msg.v !== PROTOCOL_VERSION) {
    return { ok: false, code: 'version', of: msg.t };
  }
  return { ok: true, msg };
}
