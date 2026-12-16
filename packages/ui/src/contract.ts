import type { ErrorCode, RoomView } from '@mh-tabletop/platform';
import type { ComponentType } from 'react';

/** How much room the table has, measured on its frame: under 640 px, under 1024 px, or more. */
export type Layout = 'compact' | 'regular' | 'wide';

/** The server's answer when it refused this seat's last message. */
export interface Refusal {
  code: ErrorCode;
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
  id: string;
  /** What happened, e.g. "played a 7"; a whole sentence when there is no `seatId`. */
  text: string;
  seatId?: string;
}

/** Everything a game gives the platform to be played in the browser. */
export interface GameUi<V, I> {
  Table: ComponentType<TableProps<V, I>>;
  Seat?: ComponentType<SeatProps<V>>;
  Result?: ComponentType<ResultProps<V>>;
  /** A short how-to-play, shown in a sheet. */
  Rules?: ComponentType;
  /** The game's own move history, from its view. */
  log?(view: V): readonly LogEntry[];
}
