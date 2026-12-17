import type { GameModule } from '../game';
import type {
  ClientMessage,
  Move,
  Phase,
  RoomSettings,
  ServerMessage,
} from '../protocol';
import type { Rng } from '../rng';

export interface Seat {
  id: string;
  /** Proves ownership of the seat on rejoin. Never leaves the server except in its own welcome. */
  secret: string;
  name: string;
  connected: boolean;
  /** The seat's current connection, for the adapter only; never part of a view. */
  conn: string | null;
  /** When the seat last lost its connection; `null` while connected. */
  disconnectedAt: number | null;
  ready: boolean;
  joinedAt: number;
  /** The page that holds the seat, so another page can be kept from taking it by itself. */
  holder: string | null;
}

/** A connection without a seat asks for the seat of a player who is away. */
export interface Claim {
  id: string;
  seatId: string;
  /** The asking connection, for the adapter only; never part of a view. */
  conn: string;
  page: string;
}

export interface RoomState<S = unknown> {
  code: string;
  gameId: string;
  phase: Phase;
  /** How many games have started here; also the number of the current one. */
  gameNumber: number;
  /** Who is host now: the owner, or whoever stands in while the owner is away. */
  hostSeatId: string;
  /** Whose table it is: they get the host role back when they return. */
  ownerSeatId: string;
  /** When someone starts standing in for an owner who is away, if they stay away. */
  hostDeadline: number | null;
  seats: Seat[];
  settings: RoomSettings;
  game: S | null;
  seed: string | null;
  /** Every accepted intent since the game started, so the game can be replayed. */
  intents: Array<{ seatId: string; intent: unknown }>;
  /** `deadline` is when the earliest automatic move falls due, if any. */
  turn: { key: string; startedAt: number; deadline: number | null } | null;
  /** Open requests for a seat, oldest first. */
  claims: Claim[];
  /** The latest seats that moved to another device, oldest first. */
  moves: Move[];
  createdAt: number;
  updatedAt: number;
}

/** A room as it was saved, perhaps by an older version that didn't keep everything yet. */
export type SavedRoom = Omit<RoomState, LaterFields | 'settings'> &
  Partial<Pick<RoomState, LaterFields>> & { settings: Partial<RoomSettings> };
type LaterFields = 'gameNumber' | 'claims' | 'moves' | 'ownerSeatId' | 'hostDeadline';

export type RoomInput =
  | { kind: 'msg'; conn: string; seatId: string | null; msg: ClientMessage }
  /** A connection closed: a seat's, ignored unless it is the current one, or one without a seat. */
  | { kind: 'disconnect'; seatId: string | null; conn: string }
  /** The alarm rang; `turnKey` is the turn it was set in, if a game was running. */
  | { kind: 'timer'; turnKey: string | null };

/**
 * A message to send. `{ seatId }` goes to that seat's current connection,
 * `{ conn }` to one specific connection (a welcome, or an error back to the
 * sender), and `'all'` to every connected seat; `'all'` only ever carries a
 * payload identical for everyone.
 */
export interface Outgoing {
  to: { seatId: string } | { conn: string } | 'all';
  msg: ServerMessage;
}

export interface RoomCtx {
  now: number;
  game: GameModule<unknown, unknown, unknown>;
  /** Seat order and seeds; tests inject one, rooms default to a fresh seed. */
  rng?: Rng;
}

export interface RoomResult {
  state: RoomState;
  out: Outgoing[];
  /** Bind this connection to this seat before delivering `out`. */
  bind?: { conn: string; seatId: string };
  /** Close these connections: a seat taken over by a newer connection. */
  drop?: string[];
}
