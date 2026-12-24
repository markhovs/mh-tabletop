import { harboursOf, numbered } from './board';
import type { Board, Good } from './types';

const GOODS_ROW_BY_ROW = [
  ...[1, 0, 2],
  ...[2, 2, null, 4],
  ...[3, 0, 1, 3, 0],
  ...[2, 4, 3, 4],
  ...[0, 3, 1],
] as (Good | null)[];

/** The same friendly island every time. */
export const firstFlight: Board = {
  gardens: numbered(GOODS_ROW_BY_ROW, 5),
  harbours: harboursOf([0, 1, 2, 3, 4, 5]),
};

interface Start {
  cottage: number;
  bridge: number;
}

/** Each has the same chances here, and all five goods. */
const HOMES: readonly (readonly [Start, Start])[] = [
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
];

/** Where everyone starts; the second cottage brings the first goods. */
export const firstHomes = (players: number) => HOMES.slice(0, players);
