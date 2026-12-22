import type { PlayerId } from '@mh-tabletop/platform';

export type Role = 'adventurer' | 'guardian';
export type Chamber = 'gold' | 'fire' | 'empty';

/** One number for each kind of chamber. */
export type Counts = Record<Chamber, number>;

export interface Door {
  holds: Chamber;
  open: boolean;
}

/** One opening: who opened which chamber, and what was in it. */
export interface Opening {
  round: number;
  by: PlayerId;
  of: PlayerId;
  door: number;
  found: Chamber;
}

export interface Ending {
  side: Role;
  /** All the gold found, all the fire found, or no rounds left. */
  why: 'gold' | 'fire' | 'time';
}

export interface TempleState {
  seed: string;
  players: PlayerId[];
  roles: Record<PlayerId, Role>;
  /** Which of the portraits of their role everyone has, from 0. */
  faces: Record<PlayerId, number>;
  /** Everyone's chambers this round, in the order they lie on the table. */
  doors: Record<PlayerId, Door[]>;
  /** From 1. */
  round: number;
  /** Who is done looking at what they have this round. */
  ready: PlayerId[];
  key: PlayerId;
  /** Chambers that may still be opened this round. */
  left: number;
  total: Counts;
  found: Counts;
  /** Every opening of the game, the latest last. */
  opened: Opening[];
  over: Ending | null;
  moves: number;
}

export type TempleIntent =
  { type: 'ready' } | { type: 'open'; of: PlayerId; door: number };

export interface TempleView {
  you: PlayerId | null;
  /** Your role; `null` for someone who watches. */
  role: Role | null;
  /** Which of the portraits of your role is yours. */
  face: number | null;
  /** What is behind your closed doors, though not behind which. */
  holds: Counts | null;
  /** Everyone's chambers: what was found in each, or `null` while it is closed. */
  doors: Record<PlayerId, (Chamber | null)[]>;
  round: number;
  phase: 'looking' | 'opening' | 'over';
  ready: PlayerId[];
  key: PlayerId;
  left: number;
  total: Counts;
  found: Counts;
  opened: Opening[];
  /** How it ended, with who everyone was. */
  over:
    | (Ending & { roles: Record<PlayerId, Role>; faces: Record<PlayerId, number> })
    | null;
}

/** What a finished game passes on to the next one at the same table. */
export interface Carried {
  /** Who opened the last gold there was found. */
  goldBy: PlayerId | null;
}

/** What the table's score keeps of a finished game, beside who played and who won. */
export interface TempleSummary extends Ending {
  guardians: PlayerId[];
}
