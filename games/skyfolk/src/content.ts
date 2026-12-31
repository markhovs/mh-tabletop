import type { PlayerId } from '@mh-tabletop/platform';

import {
  ACTIONS,
  type Action,
  type CardKind,
  type Good,
  type Goods,
  LANDMARKS,
  type Landmark,
  type Piece,
} from './types';

/** What each costs, in the order of `GOODS`. */
export const COST: Record<Piece | 'card', Goods> = {
  bridge: [1, 1, 0, 0, 0],
  airship: [1, 0, 1, 0, 0],
  cottage: [1, 1, 1, 1, 0],
  windmill: [0, 0, 0, 2, 3],
  card: [0, 0, 1, 1, 1],
};

/** How many of each piece a player has. */
export const PIECES: Record<Piece, number> = {
  bridge: 15,
  airship: 15,
  cottage: 5,
  windmill: 4,
};

export const POINTS = {
  cottage: 1,
  windmill: 2,
  lantern: 1,
  route: 2,
  circle: 2,
  landmark: 1,
};
/**
 * The kites each village begins with, those that are spare, how many make a point, and
 * how many villages have some left when the game ends.
 */
export const KITES = { each: 5, spare: 10, point: 2, last: 3 };
export const TO_WIN = 10;

/** Whoever holds more than this when a 7 is rolled returns half. */
export const HAND_LIMIT = 7;
/** Whose the cottages are of a colour that nobody plays. */
export const NOBODY = '';
export const ROUTE_FROM = 5;
export const CIRCLE_FROM = 3;

/** What the supply asks for one of another good. */
export const RATES = { supply: 4, anyHarbour: 3, ownHarbour: 2 };

const deckOf = (cards: Record<Action, number>): readonly CardKind[] => [
  ...ACTIONS.flatMap((kind) => Array.from({ length: cards[kind] }, () => kind)),
  ...LANDMARKS,
];

const gardensOf = (counts: Goods, hollow: number): readonly (Good | null)[] => [
  ...([0, 1, 2, 3, 4] as const).flatMap((good) =>
    Array.from({ length: counts[good] }, () => good),
  ),
  ...Array.from({ length: hollow }, () => null),
];

/** What lies in the box for so many players. */
export interface Box {
  /** How many cards there are of each good. */
  supply: number;
  deck: readonly CardKind[];
  /** The gardens; a `null` is a Hollow Isle. */
  gardens: readonly (Good | null)[];
  /** The numbers in the order they are laid, round and round to the middle. */
  numbers: readonly number[];
  /** The pieces of coast in their places, counterclockwise from the left of the first garden. */
  coast: readonly ('long' | 'short')[];
}

const FOUR: Box = {
  supply: 19,
  deck: deckOf({ stormcaller: 14, builders: 2, windfall: 2, gathering: 2 }),
  gardens: gardensOf([4, 3, 4, 4, 3], 1),
  numbers: [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11],
  coast: ['long', 'long', 'long', 'long', 'long', 'long'],
};

const SIX: Box = {
  supply: 24,
  deck: deckOf({ stormcaller: 20, builders: 3, windfall: 3, gathering: 3 }),
  gardens: gardensOf([6, 5, 6, 6, 5], 2),
  numbers: [
    ...[2, 5, 4, 6, 3, 9, 8, 11, 11, 10, 6, 3, 8, 4],
    ...[8, 10, 11, 12, 10, 5, 4, 9, 5, 9, 12, 3, 2, 6],
  ],
  coast: [
    ...(['short', 'long', 'short', 'long', 'long'] as const),
    ...(['short', 'long', 'short', 'long', 'long'] as const),
  ],
};

/** Whether so many play on the island of thirty gardens, two of them in each turn. */
export const isLarge = (players: number): boolean => players > 4;
export const boxFor = (players: number): Box => (isLarge(players) ? SIX : FOUR);
/** The most there is of a good at any table. */
export const MOST = SIX.supply;
/** In a large game, whoever sits so many places on acts after you. */
export const PAIRED = 3;
/** Who acts right after this turn, as the second of the pair, if anyone does. */
export const partnerOf = (
  players: readonly PlayerId[],
  { turn, second = false }: { turn: PlayerId; second?: boolean },
): PlayerId | null =>
  isLarge(players.length) && !second
    ? (players[(players.indexOf(turn) + PAIRED) % players.length] ?? null)
    : null;

interface Coast {
  /** In edges. */
  length: number;
  pieces: readonly (readonly { edge: number; good: Good | null }[])[];
}

/** The four short pieces that a large island has between the long ones. */
const SHORT: Coast = {
  length: 2,
  pieces: [[], [{ edge: 0, good: null }], [{ edge: 0, good: 2 }], []],
};

/**
 * The six long pieces of coast. Each is five edges long, counted counterclockwise,
 * and has a harbour in its middle, or two towards its ends. In this order they
 * make the coast of the first flight.
 */
const LONG: Coast = {
  length: 5,
  pieces: [
    [{ edge: 2, good: 4 }],
    [
      { edge: 1, good: 3 },
      { edge: 4, good: null },
    ],
    [{ edge: 2, good: 0 }],
    [
      { edge: 1, good: 1 },
      { edge: 4, good: null },
    ],
    [{ edge: 2, good: null }],
    [
      { edge: 1, good: 2 },
      { edge: 4, good: null },
    ],
  ],
};
export const COASTS = { long: LONG, short: SHORT };

/** How likely a number is: this many of the 36 rolls. */
export const dots = (number: number | null): number =>
  number === null ? 0 : 6 - Math.abs(7 - number);

/** Whether a card is a landmark: a point, never played. */
export const isLandmark = (kind: CardKind): kind is Landmark =>
  (LANDMARKS as readonly CardKind[]).includes(kind);
