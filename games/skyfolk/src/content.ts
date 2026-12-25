import {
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
  cottage: [1, 1, 1, 1, 0],
  windmill: [0, 0, 0, 2, 3],
  card: [0, 0, 1, 1, 1],
};

/** How many of each piece a player has. */
export const PIECES: Record<Piece, number> = { bridge: 15, cottage: 5, windmill: 4 };

export const POINTS = { cottage: 1, windmill: 2, route: 2, circle: 2, landmark: 1 };
export const TO_WIN = 10;

/** How many cards there are of each good. */
export const SUPPLY = 19;
/** Whoever holds more than this when a 7 is rolled returns half. */
export const HAND_LIMIT = 7;
export const ROUTE_FROM = 5;
export const CIRCLE_FROM = 3;

/** What the supply asks for one of another good. */
export const RATES = { supply: 4, anyHarbour: 3, ownHarbour: 2 };

const ACTION_CARDS: Record<Action, number> = {
  stormcaller: 14,
  builders: 2,
  windfall: 2,
  gathering: 2,
};

export const DECK: readonly CardKind[] = [
  ...Object.entries(ACTION_CARDS).flatMap(([kind, n]) =>
    Array.from({ length: n }, () => kind as Action),
  ),
  ...LANDMARKS,
];

/** The nineteen gardens; the `null` is the Hollow Isle. */
export const GARDENS: readonly (Good | null)[] = [
  ...[0, 0, 0, 0],
  ...[1, 1, 1],
  ...[2, 2, 2, 2],
  ...[3, 3, 3, 3],
  ...[4, 4, 4],
  null,
] as (Good | null)[];

/** The numbers in the order they are laid, round and round to the middle. */
export const NUMBERS: readonly number[] = [
  5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11,
];

/**
 * The six pieces of coast. Each is five edges long, counted counterclockwise,
 * and has a harbour in its middle, or two towards its ends. In this order they
 * make the coast of the first flight.
 */
export const COAST_LENGTH = 5;
export const COASTS: readonly (readonly { edge: number; good: Good | null }[])[] = [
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
];

/** How likely a number is: this many of the 36 rolls. */
export const dots = (number: number | null): number =>
  number === null ? 0 : 6 - Math.abs(7 - number);

/** Whether a card is a landmark: a point, never played. */
export const isLandmark = (kind: CardKind): kind is Landmark =>
  (LANDMARKS as readonly CardKind[]).includes(kind);
