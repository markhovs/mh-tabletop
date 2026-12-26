import { harboursOf, numbered } from './board';
import { boxFor, isLarge } from './content';
import type { Board, Good } from './types';

const row = (...goods: (Good | null)[]) => goods;

interface Start {
  cottage: number;
  bridge: number;
}

/** The same friendly island every time, and where everyone's homes are on it. */
interface FirstFlight {
  board: Board;
  /** For each colour; the second cottage brings the first goods. */
  homes: readonly (readonly [Start, Start])[];
}

/** The pieces of coast in the order in which they are numbered. */
const SHOWN = { long: [0, 1, 2, 3, 4, 5], short: [0, 1, 2, 3] };

const SMALL_GOODS = [
  ...row(1, 0, 2),
  ...row(2, 2, null, 4),
  ...row(3, 0, 1, 3, 0),
  ...row(2, 4, 3, 4),
  ...row(0, 3, 1),
];

/** Each has the same chances here, and all five goods. */
const SMALL: FirstFlight = {
  board: {
    gardens: numbered(SMALL_GOODS, boxFor(4), 5),
    harbours: harboursOf(SMALL_GOODS, boxFor(4), SHOWN),
  },
  homes: [
    [
      { cottage: 29, bridge: 36 },
      { cottage: 44, bridge: 57 },
    ],
    [
      { cottage: 31, bridge: 40 },
      { cottage: 16, bridge: 18 },
    ],
    [
      { cottage: 4, bridge: 3 },
      { cottage: 41, bridge: 53 },
    ],
    [
      { cottage: 34, bridge: 44 },
      { cottage: 18, bridge: 22 },
    ],
  ],
};

const LARGE_GOODS = [
  ...row(1, 2, null),
  ...row(1, 3, 4, 1),
  ...row(0, 4, 0, 3, 2),
  ...row(null, 2, 3, 4, 2, 3),
  ...row(0, 4, 2, 1, 0),
  ...row(0, 3, 0, 3),
  ...row(1, 2, 4),
];
/** Laid by hand for this island, in no order from a corner. */
const LARGE_NUMBERS = [
  ...[10, 6, null],
  ...[6, 2, 9, 11],
  ...[3, 11, 5, 10, 4],
  ...[null, 5, 4, 6, 3, 8],
  ...[12, 10, 2, 4, 11],
  ...[8, 3, 9, 5],
  ...[9, 12, 8],
];

const LARGE: FirstFlight = {
  board: {
    gardens: LARGE_GOODS.map((good, hex) => ({
      good,
      number: LARGE_NUMBERS[hex] ?? null,
    })),
    harbours: harboursOf(LARGE_GOODS, boxFor(6), SHOWN),
  },
  homes: [
    [
      { cottage: 15, bridge: 18 },
      { cottage: 43, bridge: 55 },
    ],
    [
      { cottage: 50, bridge: 66 },
      { cottage: 47, bridge: 62 },
    ],
    [
      { cottage: 23, bridge: 28 },
      { cottage: 32, bridge: 41 },
    ],
    [
      { cottage: 65, bridge: 88 },
      { cottage: 45, bridge: 58 },
    ],
    [
      { cottage: 71, bridge: 96 },
      { cottage: 59, bridge: 80 },
    ],
    [
      { cottage: 5, bridge: 4 },
      { cottage: 30, bridge: 38 },
    ],
  ],
};

export const firstFlight = (players: number): FirstFlight =>
  isLarge(players) ? LARGE : SMALL;
