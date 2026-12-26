import type { PlayerId } from '@mh-tabletop/platform';

/** The goods in the order every list of them has. */
export const GOODS = ['bloomwood', 'amber', 'silk', 'sunseed', 'skyglass'] as const;
/** A good, as its place in `GOODS`. */
export type Good = 0 | 1 | 2 | 3 | 4;
/** How many of each good. */
export type Goods = [number, number, number, number, number];
/**
 * What a trade does for whoever's turn it is: more of one good, less of
 * another. One number for each good, so nobody can swap a good for itself.
 */
export type Trade = Goods;

export const LANDMARKS = [
  'moon-gate',
  'star-dome',
  'bell-tower',
  'cloud-fountain',
  'wind-harp',
] as const;
export type Landmark = (typeof LANDMARKS)[number];
/** The cards that are played, one a turn. */
export const ACTIONS = ['stormcaller', 'builders', 'windfall', 'gathering'] as const;
export type Action = (typeof ACTIONS)[number];
export type CardKind = Action | Landmark;

export type Piece = 'bridge' | 'cottage' | 'windmill';

export interface Garden {
  /** What grows here; nothing on the Hollow Isle. */
  good: Good | null;
  /** The roll that brings it. */
  number: number | null;
}

export interface Harbour {
  edge: number;
  /** The good it trades two for one; `null` trades three of anything. */
  good: Good | null;
}

/** An island as it was laid, by the places of its `Land`. */
export interface Board {
  gardens: Garden[];
  harbours: Harbour[];
}

export interface Home {
  by: PlayerId;
  windmill: boolean;
}

export interface Held {
  kind: CardKind;
  /** The turn it was bought in, which is too early to play it. */
  turn: number;
}

/** The dice everyone threw. */
export type Throws = Record<PlayerId, [number, number]>;

/** What is asked now, and of whom. */
export type Step =
  /** The host may have the island laid again. */
  | { kind: 'board' }
  /**
   * Dice for the first turn. Whoever is `among` them throws once a round, in
   * any order; those who tie for the highest go on to the next.
   */
  | { kind: 'first'; round: number; among: PlayerId[]; thrown: Throws }
  /** The first cottages, once round and once back. */
  | { kind: 'cottage'; placed: number }
  | { kind: 'bridge'; placed: number; from: number }
  | { kind: 'roll' }
  /** Everyone with too much gives back this many. */
  | { kind: 'discard'; owes: Record<PlayerId, number> }
  | { kind: 'storm' }
  | { kind: 'steal'; from: PlayerId[] }
  /** Bridges to build for free. */
  | { kind: 'bridges'; left: number }
  | { kind: 'act' }
  | { kind: 'over'; winner: PlayerId };

/** What someone says to the player whose turn it is. */
export type Answer = { kind: 'yes' } | { kind: 'no' } | { kind: 'trade'; trade: Trade };

/** The trades on the table, all as whoever's turn it is would make them. */
export interface Talk {
  offer: { id: number; trade: Trade } | null;
  answers: Record<PlayerId, Answer>;
}

/** Everything that happened, in order. What only some may know is `null` for the rest. */
export type Happening =
  | { type: 'laid' }
  /** Dice for the first turn. */
  | { type: 'threw'; by: PlayerId; dice: [number, number] }
  | { type: 'tied'; who: PlayerId[] }
  | { type: 'first'; by: PlayerId; sum: number }
  | { type: 'placed'; by: PlayerId; what: 'bridge' | 'cottage'; at: number }
  | { type: 'goods'; to: PlayerId; goods: Goods }
  | { type: 'turn'; by: PlayerId; second?: boolean }
  | { type: 'rolled'; by: PlayerId; dice: [number, number] }
  /** `short` are the goods there were too few of, so not everything came. */
  | { type: 'harvest'; got: Record<PlayerId, Goods>; short: Good[] }
  | { type: 'returned'; by: PlayerId; goods: Goods }
  | { type: 'storm'; by: PlayerId; to: number }
  | { type: 'stolen'; by: PlayerId; from: PlayerId; good: Good | null }
  | { type: 'built'; by: PlayerId; what: Piece; at: number; free: boolean }
  | { type: 'bought'; by: PlayerId }
  | { type: 'played'; by: PlayerId; card: Action }
  | { type: 'windfall'; by: PlayerId; goods: Goods }
  | { type: 'gathered'; by: PlayerId; good: Good; from: Record<PlayerId, number> }
  /** With another player, or with the supply. */
  | { type: 'traded'; by: PlayerId; with: PlayerId | null; trade: Trade }
  | { type: 'route'; to: PlayerId | null }
  | { type: 'circle'; to: PlayerId }
  | { type: 'won'; by: PlayerId };

/** What lies on the island for all to see. */
export interface Island {
  board: Board;
  bridges: Record<number, PlayerId>;
  homes: Record<number, Home>;
  /** The garden the storm is over. */
  storm: number;
}

export interface SkyfolkState extends Island {
  seed: string;
  /** In turn order. */
  players: PlayerId[];
  host: PlayerId;
  /** The host chose a balanced island. */
  balanced: boolean;
  /** How often the island was laid. */
  laid: number;
  hands: Record<PlayerId, Goods>;
  cards: Record<PlayerId, Held[]>;
  /** The top is the end. */
  deck: CardKind[];
  /** How many Stormcallers each has played. */
  callers: Record<PlayerId, number>;
  route: PlayerId | null;
  circle: PlayerId | null;
  turn: PlayerId;
  /** Counts the turns from 1; 0 while the first cottages are placed. */
  turns: number;
  /**
   * In a game of five or six, whether this turn is the second of a pair: no
   * dice, and trades only with the supply. Tables from before have none.
   */
  second?: boolean;
  rolled: boolean;
  /** A card was played this turn. */
  carded: boolean;
  step: Step;
  talk: Talk;
  /** Counts the offers, so an answer says which one it is for. */
  offers: number;
  /** The latest of them; `total` is how many there were. */
  happened: Happening[];
  total: number;
  /** How many there were before the latest move. */
  before: number;
  /** How long this step has shown what happens, in ms: that is not time to think. */
  shows: number;
  moves: number;
}

export type SkyfolkIntent =
  | { type: 'begin' }
  | { type: 'again' }
  | { type: 'place'; at: number }
  | { type: 'roll' }
  | { type: 'return'; goods: Goods }
  | { type: 'storm'; to: number }
  | { type: 'steal'; from: PlayerId }
  | { type: 'build'; what: Piece; at: number }
  | { type: 'buy' }
  | { type: 'play'; card: 'stormcaller' | 'builders' }
  | { type: 'play'; card: 'windfall'; goods: Goods }
  | { type: 'play'; card: 'gathering'; good: Good }
  /** A trade with the supply, at the best rate of each good. */
  | { type: 'supply'; trade: Trade }
  | { type: 'offer'; trade: Trade }
  | { type: 'withdraw' }
  | { type: 'answer'; offer: number; yes: boolean }
  /** Someone else's own idea, an answer to an offer or out of nowhere. */
  | { type: 'propose'; trade: Trade }
  | { type: 'retract' }
  | { type: 'decline'; with: PlayerId }
  /** The trade is named, so nobody agrees to one that has just changed. */
  | { type: 'deal'; with: PlayerId; trade: Trade }
  | { type: 'end' };

export interface SkyfolkView extends Island {
  you: PlayerId | null;
  host: PlayerId;
  players: PlayerId[];
  /** Your own goods and cards; `null` for someone who watches. */
  hand: Goods | null;
  cards: { kind: CardKind; fresh: boolean }[] | null;
  /** How many goods and cards everyone holds. */
  holds: Record<PlayerId, { goods: number; cards: number }>;
  callers: Record<PlayerId, number>;
  route: PlayerId | null;
  circle: PlayerId | null;
  /** What all can see; everything, once the game is over. */
  points: Record<PlayerId, number>;
  /** Everyone's landmarks, once the game is over. */
  landmarks: Record<PlayerId, Landmark[]> | null;
  turn: PlayerId;
  turns: number;
  /** The second turn of a pair: no dice, and trades only with the supply. */
  second: boolean;
  rolled: boolean;
  carded: boolean;
  step: Step;
  talk: Talk;
  /** How many of each good the supply has, where 2 means two or more. */
  stock: Goods;
  deck: number;
  happened: Happening[];
  total: number;
}

/** What brings points. */
export type Source = 'cottage' | 'windmill' | 'route' | 'circle' | 'landmark';
/** One part of someone's points. */
export interface Part {
  source: Source;
  /** How many of them there are. */
  count: number;
  points: number;
  landmark: Landmark | null;
}
