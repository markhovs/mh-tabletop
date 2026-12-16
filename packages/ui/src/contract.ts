import type { ErrorCode, RoomView } from '@mh-tabletop/platform';
import type { ComponentType } from 'react';

/** How much room the table has, measured on its stage: under 640 px, under 1024 px, or more. */
export type Layout = 'compact' | 'regular' | 'wide';

/** The stage's size in CSS pixels, and the frame's unit (the size everything on the table grows from). */
export interface StageSize {
  width: number;
  height: number;
  unit: number;
}

/**
 * How far the frame reaches into the stage from each edge, in CSS pixels: its
 * controls, your seat with the tray, and a seat rail. Seats placed `around`
 * the stage are not edges, so they are not counted here: find them in the
 * seat anchors. A game may draw under the frame, but keeps what matters clear.
 */
export interface StageInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Where each seat sits, in stage coordinates (CSS pixels from its top left), by
 * seat id: the centre of the player's avatar.
 */
export type SeatAnchors = Readonly<Record<string, { x: number; y: number }>>;

/**
 * How the platform seats the players around the game's stage:
 * `around` the edge, facing the middle (card games), or in a `rail` along one
 * side so the stage keeps the middle (board games).
 */
export type Seating = 'around' | 'rail';

/** The server's answer when it refused this seat's last message. */
export interface Refusal {
  /** `no_answer` comes from the page itself: the server stayed silent. */
  code: ErrorCode | 'no_answer';
  message: string;
}

/** What a game's table view receives. It owns everything inside the stage. */
export interface TableProps<V, I> {
  view: V;
  room: RoomView<V>;
  you: string | null;
  send(intent: I): void;
  /** The intent waiting for the server's answer, if any. */
  pending: I | null;
  refusal: Refusal | null;
  layout: Layout;
  /** False while the connection is being restored: hold moves until it is back. */
  connected: boolean;
  stage: StageSize;
  insets: StageInsets;
  seats: SeatAnchors;
}

/** A game's extra content inside one seat, such as a hand count or chips. */
export interface SeatProps<V> {
  seatId: string;
  view: V;
  layout: Layout;
}

export interface ResultProps<V> {
  view: V;
  room: RoomView<V>;
  you: string | null;
}

/** One line of history. With `seatId`, the platform shows the seat's name before `text`. */
export interface LogEntry {
  /** The same for the same event in every view, even after older ones are dropped. */
  id: string;
  /** What happened, e.g. "played a 7"; a whole sentence when there is no `seatId`. */
  text: string;
  seatId?: string;
}

/** Everything a game gives the platform to be played in the browser. */
export interface GameUi<V, I> {
  /**
   * The stage: the whole table behind the frame. It may draw with DOM, SVG,
   * canvas or WebGL. It stays up when the game is over, under the result, and a
   * rematch starts a new one.
   */
  Table: ComponentType<TableProps<V, I>>;
  /** Defaults to `around`. */
  seating?: Seating;
  /** What you hold and can do, shown with you at the bottom of the table: a hand, resources, actions. */
  Tray?: ComponentType<TableProps<V, I>>;
  Seat?: ComponentType<SeatProps<V>>;
  Result?: ComponentType<ResultProps<V>>;
  /** A short how-to-play, shown in a sheet. */
  Rules?: ComponentType;
  /** The game's own move history, from its view. */
  log?(view: V): readonly LogEntry[];
}
