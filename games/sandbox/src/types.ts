export type CardId = string;

/** One move, as everyone saw it: a card played, or `null` for a pass. */
export interface LogEntry {
  /** Which move of the game it was, from 0. */
  move: number;
  seatId: string;
  card: CardId | null;
}

/** Authoritative state. Hands and the deck are secret; only views leave the server. */
export interface SandboxState {
  players: string[];
  hands: Record<string, CardId[]>;
  played: Record<string, CardId[]>;
  deck: CardId[];
  /** 1-based; the game is over once it passes `rounds`. */
  round: number;
  /** How many rounds this game has. */
  rounds?: number;
  /** Index into `players` of whoever moves now. */
  seat: number;
  moves: number;
  /** The last few moves, newest last; public. */
  log: LogEntry[];
}

export type SandboxIntent = { type: 'play'; card: CardId } | { type: 'pass' };

export interface SandboxView {
  you: string | null;
  hand: CardId[];
  handCounts: Record<string, number>;
  played: Record<string, CardId[]>;
  scores: Record<string, number>;
  deckCount: number;
  round: number;
  active: string | null;
  winners: string[] | null;
  log: LogEntry[];
}
