import type { GameModule } from '../game';
import type { Owl } from '../owl';
import type {
  ClientMessage,
  CutShort,
  FinishedGame,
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
  /** No other seat that is sat in has its colour. */
  owl: Owl;
  connected: boolean;
  /** The seat's current connection, for the adapter only; never part of a view. */
  conn: string | null;
  /** When the seat last lost its connection; `null` while connected. */
  disconnectedAt: number | null;
  /** The game has moved for them since they left: nobody waits that long for them again. */
  stoodIn: boolean;
  ready: boolean;
  joinedAt: number;
  /** The page that holds the seat, so another page can be kept from taking it by itself. */
  holder: string | null;
  /** The host removed its player: the game moves for it until someone takes it. */
  open: boolean;
}

/** A connection without a seat asks for the seat of a player who is away, or for an open one. */
export interface Claim {
  id: string;
  seatId: string;
  /** The asking connection, for the adapter only; never part of a view. */
  conn: string;
  page: string;
  /** The newcomer's name, for an open seat. */
  name: string | null;
  /** The newcomer's owl, for an open seat, if they chose one. */
  owl: Owl | null;
}

/** Someone following the table without a seat, for as long as they are connected. */
export interface Watcher {
  id: string;
  name: string;
  /** Their connection, for the adapter only; never part of a view. */
  conn: string;
  /** So a page that reconnects keeps one place. */
  page: string;
  /** The owl they would sit down with, if they chose one. */
  owl: Owl | null;
  /** Wants a seat as soon as no game runs. */
  next: boolean;
}

export interface RoomState<S = unknown> {
  code: string;
  gameId: string;
  phase: Phase;
  /** How many games have started here; also the number of the current one. */
  gameNumber: number;
  /** The rules' version the game was started under. */
  gameVersion: number;
  /** What cut the last game short, if anything did. */
  endedBy: CutShort | null;
  /** Who is host now: the owner, or whoever stands in while the owner is away. */
  hostSeatId: string;
  /** Whose table it is: they get the host role back when they return. */
  ownerSeatId: string;
  /** When someone starts standing in for an owner who is away, if they stay away. */
  hostDeadline: number | null;
  seats: Seat[];
  /**
   * The seats the current game is played with. Whoever sat down since is not
   * among them, and the game has never heard of them.
   */
  players: string[];
  settings: RoomSettings;
  /** What the table's password hashes to, or `null` without one; never part of a view. */
  password: { salt: string; hash: string } | null;
  game: S | null;
  /** What the finished games passed on to the next, or `null`; never part of a view. */
  carried: unknown;
  /** The games finished here, oldest first, at most `MAX_SCORES` of them. */
  scores: FinishedGame[];
  seed: string | null;
  /** Every accepted intent since the game started, so the game can be replayed. */
  intents: Array<{ seatId: string; intent: unknown }>;
  /** `deadline` is when the earliest automatic move falls due, if any. */
  turn: { key: string; startedAt: number; deadline: number | null } | null;
  watchers: Watcher[];
  /** Open requests for a seat, oldest first. */
  claims: Claim[];
  /** The latest seats that moved to another device, oldest first. */
  moves: Move[];
  createdAt: number;
  updatedAt: number;
}

/** A room as it was saved, perhaps by an older version that didn't keep everything yet. */
export type SavedRoom = Omit<RoomState, LaterFields | 'settings' | 'seats'> &
  Partial<Omit<Pick<RoomState, LaterFields>, 'claims' | 'watchers'>> & {
    settings: Partial<RoomSettings>;
    /** What `endedBy` was while an update was the only reason. */
    endedByUpdate?: boolean;
    seats: Array<Later<Seat, 'open' | 'stoodIn' | 'owl'>>;
    watchers?: Array<Later<Watcher, 'next' | 'owl'>>;
    claims?: Array<Later<Claim, 'name' | 'owl'>>;
  };
type Later<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
type LaterFields =
  | 'password'
  | 'gameNumber'
  | 'gameVersion'
  | 'endedBy'
  | 'watchers'
  | 'claims'
  | 'moves'
  | 'ownerSeatId'
  | 'hostDeadline'
  | 'players'
  | 'carried'
  | 'scores';

/** What the room decides on. A password is hashed first, so it comes as an input of its own. */
export type RoomMessage = Exclude<ClientMessage, { t: 'password' }>;

export type RoomInput =
  | { kind: 'msg'; conn: string; seatId: string | null; msg: RoomMessage }
  | {
      kind: 'password';
      conn: string;
      seatId: string | null;
      password: RoomState['password'];
    }
  /** A connection closed: a seat's, ignored unless it is the current one, or one without a seat. */
  | { kind: 'disconnect'; seatId: string | null; conn: string }
  /** Someone with the link, but no seat, ends a game that everyone has left. */
  | { kind: 'abandon' }
  /** The alarm rang; `turnKey` is the turn it rang in, if a game was running. */
  | { kind: 'timer'; turnKey: string | null };

/**
 * A message to send. `{ seatId }` goes to that seat's current connection,
 * `{ conn }` to one specific connection (a welcome, an error back to the
 * sender, or a watcher's view), and `'all'` to every connected seat and watcher;
 * `'all'` only ever carries a payload identical for everyone.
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
  /** Likewise for watchers who were given a seat, as no game runs any more. */
  seated?: Array<{ conn: string; seatId: string }>;
  /** Close these connections: their place was taken over by a newer one, or taken away. */
  drop?: string[];
}
