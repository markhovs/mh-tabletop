import type { PlayerId } from '@mh-tabletop/platform';

export const CHARACTERS = [
  'quartermaster',
  'saboteur',
  'smuggler',
  'envoy',
  'engineer',
] as const;
export type Character = (typeof CHARACTERS)[number];

export const ACTS = [
  'income',
  'supply',
  'airlock',
  'tax',
  'sabotage',
  'steal',
  'exchange',
] as const;
export type Act = (typeof ACTS)[number];

export interface Card {
  who: Character;
  /** Face up for everyone, and out of the game. */
  lost: boolean;
}

/** Someone's claim that stops what is being done. */
export interface Block {
  by: PlayerId;
  who: Character;
  /** It was challenged, and true. */
  proved: boolean;
}

/** What the player whose turn it is does. */
export interface Play {
  act: Act;
  by: PlayerId;
  at: PlayerId | null;
  blocks: Block[];
}

export type Loss = 'bluff' | 'challenge' | 'airlock' | 'sabotage';

/** Where the turn goes on once a crew member is lost. */
export type Then = 'stands' | 'blocks' | 'end';

/** What is asked now. */
export type Step =
  /** Two players, each choosing their first crew member. */
  | { kind: 'pick'; waiting: PlayerId[] }
  | { kind: 'act' }
  /** Does anyone challenge the claim? */
  | { kind: 'claim'; waiting: PlayerId[] }
  /** Does anyone stop it? */
  | { kind: 'block'; waiting: PlayerId[] }
  /** Does anyone challenge one of those who stop it? */
  | { kind: 'doubt'; waiting: PlayerId[] }
  | { kind: 'prove'; of: PlayerId; by: PlayerId; who: Character; block: boolean }
  | { kind: 'lose'; of: PlayerId; why: Loss; then: Then }
  | { kind: 'exchange'; drawn: Character[] }
  | { kind: 'over' };

/** Everything that happened where all could see it, in order. */
export type Happening =
  /** Two players have chosen, and each is dealt their other crew member. */
  | { type: 'dealt' }
  | { type: 'act'; by: PlayerId; act: Act; at: PlayerId | null; paid: number }
  | { type: 'challenge'; by: PlayerId; of: PlayerId; who: Character }
  /** Not shown says only that: they could not, or would not. */
  | { type: 'proof'; of: PlayerId; who: Character; shown: boolean }
  | { type: 'refund'; to: PlayerId; cells: number }
  | { type: 'block'; by: PlayerId; who: Character }
  | { type: 'blocked'; act: Act; by: PlayerId; at: PlayerId | null }
  | { type: 'gain'; to: PlayerId; cells: number }
  | { type: 'stolen'; by: PlayerId; from: PlayerId; cells: number }
  | { type: 'draw'; by: PlayerId }
  | { type: 'exchanged'; by: PlayerId }
  | { type: 'lost'; of: PlayerId; who: Character; why: Loss }
  | { type: 'out'; who: PlayerId; cells: number }
  | { type: 'won'; by: PlayerId };

export interface MutinyState {
  seed: string;
  /** In turn order. */
  players: PlayerId[];
  hands: Record<PlayerId, Card[]>;
  cells: Record<PlayerId, number>;
  /** In no particular order: cards are drawn from it at random. */
  deck: Character[];
  /** What each has chosen as their first crew member, in a game for two that starts so. */
  picks: Record<PlayerId, Character>;
  turn: PlayerId;
  play: Play | null;
  step: Step;
  /** Counts the questions, so an answer says which one it is for. */
  asked: number;
  happened: Happening[];
  /** How many had happened before the move that led to this question. */
  before: number;
  moves: number;
}

export type MutinyIntent =
  | { type: 'act'; step: number; act: Act; at?: PlayerId | undefined }
  | { type: 'pass'; step: number }
  | { type: 'challenge'; step: number; of: PlayerId }
  | { type: 'block'; step: number; who: Character }
  | { type: 'show'; step: number; yes: boolean }
  | { type: 'lose'; step: number; card: number }
  /** Which to keep of your own and the two you drew, counted in that order. */
  | { type: 'keep'; step: number; cards: number[] }
  | { type: 'pick'; step: number; who: Character };

/** What is asked now, as everyone may know it. */
export type Question =
  | { kind: 'pick' | 'claim' | 'block' | 'doubt'; waiting: PlayerId[] }
  | { kind: 'act' | 'exchange' | 'over' }
  | { kind: 'prove'; of: PlayerId; by: PlayerId; who: Character; block: boolean }
  | { kind: 'lose'; of: PlayerId; why: Loss };

export interface MutinyView {
  you: PlayerId | null;
  players: PlayerId[];
  /** Your own cards; `null` for someone who watches. */
  hand: Card[] | null;
  /** Everyone's cards: who was lost, or `null` while nobody may know. */
  cards: Record<PlayerId, (Character | null)[]>;
  cells: Record<PlayerId, number>;
  turn: PlayerId;
  play: Play | null;
  question: Question;
  asked: number;
  /** What you drew and choose from, while you exchange. */
  drawn: Character[] | null;
  happened: Happening[];
}

/** What a finished game passes on to the next one at the same table. */
export interface Carried {
  winner: PlayerId | null;
}
