import type {
  ErrorCode,
  FinishedGame,
  GameOptions,
  Owl,
  RoomView,
} from '@mh-tabletop/platform';
import type { ComponentType, ReactNode } from 'react';

/** How much room the table has, measured on its stage: under 640 px, under 1024 px, or more. */
export type Layout = 'compact' | 'regular' | 'wide';

/** What a game's rules are told about the table, to put first what it plays with. */
export interface RulesProps {
  options: GameOptions;
  /** How many play at the table. */
  players: number;
}

/** What a game's own settings are told, and how they change what the host chose. */
export interface SettingsProps {
  options: GameOptions;
  /** How many are at the table; `null` while there is no table yet. */
  players: number | null;
  /** Nothing can be changed right now. */
  disabled: boolean;
  /** Takes every option, changed or not. */
  onChange(options: GameOptions): void;
}

/**
 * A game's settings in its own form, for one whose choices depend on each other
 * or are better seen than read. They load apart from its table, and stand in
 * for the plain controls of its options, which show if they can't be loaded.
 */
export interface GameSettings {
  /** The controls, in the platform's look: the page may not have the game's theme. */
  Fields: ComponentType<SettingsProps>;
  /** The same choices for everyone else: what each is about, and what was chosen. */
  says(
    options: GameOptions,
    players: number,
  ): readonly (readonly [what: string, chosen: string])[];
}

/** The stage's size in CSS pixels, and the frame's unit (the size everything on the table grows from). */
export interface StageSize {
  width: number;
  height: number;
  unit: number;
  /**
   * How large to draw pieces: 1, or less where the table is short, as on a
   * phone on its side. The platform's cards and avatars follow it by themselves
   * (`--og-step` in CSS is a quarter unit times this).
   */
  piece: number;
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

/** A seat on the stage, in stage coordinates (CSS pixels from its top left). */
export interface SeatPlace {
  /** The centre of the player's avatar, or of what the game draws instead. */
  x: number;
  y: number;
  /** Everything the seat covers: the avatar, the name, what the game shows with it, your tray. */
  area: { x: number; y: number; width: number; height: number };
}

/** Where each seat sits, by seat id. */
export type SeatAnchors = Readonly<Record<string, SeatPlace>>;

/**
 * How the platform seats the players around the game's stage:
 * `around` the edge, facing the middle (card games), or in a `rail` along one
 * side so the stage keeps the middle (board games). More ways may be added.
 */
export type Seating = 'around' | 'rail';

/** The server's answer when it refused what this seat did last. */
export interface Refusal {
  /** `no_answer` comes from the page itself: the server stayed silent. */
  code: ErrorCode | 'no_answer';
  message: string;
}

/** What players point out to each other in passing, as the game's `signalSchema` has it. */
export interface TableSignals {
  /**
   * Shows something to everyone at the table. False while not connected. The
   * room passes on one every two seconds from each player, and drops the rest.
   */
  send(signal: unknown): boolean;
  /** Calls `what` with every signal as it comes, your own too; returns what ends it. */
  follow(what: (from: string, signal: unknown) => void): () => void;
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
  /** Nothing is measured yet on the very first render: expect 0 × 0 and no seats. */
  stage: StageSize;
  /** For the stage. A `Tray` is part of what the bottom inset measures, so it must not size itself from it. */
  insets: StageInsets;
  seats: SeatAnchors;
  signals: TableSignals;
  /** Whether the result lies over the stage: the end of the game has played by then. */
  resultShown: boolean;
  /** Ends the wait of `endingTime`: whoever has seen enough of the end goes on to the result. */
  showResult(): void;
}

/** A game's extra content inside one seat, such as a hand count or chips. */
export interface SeatProps<V> {
  seatId: string;
  view: V;
  layout: Layout;
}

/** What a game's own drawing of a player receives. */
export interface PlayerProps<V, I> {
  seatId: string;
  /** What to call them here: "You" in your own seat, "Empty seat" when nobody sits there. */
  name: string;
  /** The owl they chose. */
  owl: Owl;
  view: V;
  layout: Layout;
  /** The table waits for this player. */
  active: boolean;
  /**
   * A game may let players be tapped, such as to aim at them: the moves work as
   * on the stage. What takes taps says so itself (`pointer-events: auto`), as
   * all others go through to the stage.
   */
  send(intent: I): void;
  pending: I | null;
  connected: boolean;
}

export interface ResultProps<V> {
  view: V;
  room: RoomView<V>;
  you: string | null;
}

/** What a game's own score is drawn from: the finished games at the table, oldest first. */
export interface ScoreProps<V> {
  games: readonly FinishedGame[];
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
  /**
   * Wraps the stage, the players and the tray, for what they share in the
   * browser, such as a card that was lifted and waits for a target. It stays up
   * from one game to the next, so it holds nothing that a new game would not
   * make meaningless by itself.
   */
  Provider?: ComponentType<{ children: ReactNode }>;
  /** Defaults to `around`. */
  seating?: Seating;
  /**
   * What you hold and can do, shown with you at the bottom of the table: a
   * hand, resources, actions. Like the stage, it stays up when the game is over.
   */
  Tray?: ComponentType<TableProps<V, I>>;
  Seat?: ComponentType<SeatProps<V>>;
  /**
   * Draws each player of the game in a box of `size`, in place of the
   * platform's avatar and name. The platform still places them, yours beside
   * your tray, and adds the clock and who is away. Players in a `rail` keep the
   * platform's look.
   */
  Player?: {
    view: ComponentType<PlayerProps<V, I>>;
    size(stage: StageSize): { width: number; height: number };
    /**
     * Where `count` others are drawn and how large, in stage coordinates and in
     * turn order from the player after you (from the first, for someone who
     * watches), in the game as `view` shows it. Without it they sit around the
     * edge, each in a box of `size`.
     */
    places?(
      count: number,
      stage: StageSize,
      insets: StageInsets,
      view: V,
    ): readonly { x: number; y: number; width: number; height: number }[];
  };
  Result?: ComponentType<ResultProps<V>>;
  /**
   * How long the stage plays from one view of a game to the next, in ms: 0 or
   * left out where it shows the new one at once. Until then the frame keeps the
   * turn, the clock, the log and the result to itself, so that nothing gives
   * away how the move ends.
   */
  playTime?(before: V, after: V): number;
  /**
   * How long the end of the game takes to play on the stage, in ms, once the
   * last move has, before the result may cover it. A moment when left out.
   */
  endingTime?(view: V): number;
  /**
   * The result lies at the side, or below on an upright phone, for a stage that
   * is still worth looking at once the game is over. In the middle when left out.
   */
  resultAside?: boolean;
  /**
   * The score at the table, under the result, in place of the platform's
   * `Tally` of games won and played: for a game that keeps points, sides or
   * anything else in its `summarize`.
   */
  Score?: ComponentType<ScoreProps<V>>;
  /** A short how-to-play, shown in a sheet. */
  Rules?: ComponentType<RulesProps>;
  /** The game's own move history, from its view. `nameOf` gives the name for a seat's id. */
  log?(view: V, nameOf: (seatId: string) => string): readonly LogEntry[];
}
