import type { Rng } from '@mh-tabletop/platform';

import { COAST_LENGTH, COASTS, dots, GARDENS, NUMBERS } from './content';
import { ISLAND, inwards } from './land';
import type { Board, Garden, Good, Harbour } from './types';

/** The harbours of an island whose coast is put together in this order. */
export function harboursOf(order: readonly number[]): Harbour[] {
  return order.flatMap((piece, place) =>
    (COASTS[piece] ?? []).map(({ edge, good }) => ({
      edge: ISLAND.coast[place * COAST_LENGTH + edge] ?? 0,
      good,
    })),
  );
}

/** Puts the numbers on the gardens in their order, from a corner inwards, past the Hollow Isle. */
export function numbered(goods: readonly (Good | null)[], corner: number): Garden[] {
  const gardens: Garden[] = goods.map((good) => ({ good, number: null }));
  let next = 0;
  for (const hex of inwards(corner)) {
    const garden = gardens[hex];
    if (garden !== undefined && garden.good !== null)
      garden.number = NUMBERS[next++] ?? null;
  }
  return gardens;
}

/** The dots a good's gardens have on average. */
export function averageDots(gardens: readonly Garden[], good: Good): number {
  const own = gardens.filter((g) => g.good === good);
  return own.reduce((sum, g) => sum + dots(g.number), 0) / own.length;
}

const FAIR = { from: 2.5, to: 4 };

/** No three matching gardens meet, and every good has fair numbers. */
export const isBalanced = (gardens: readonly Garden[]): boolean =>
  ISLAND.corners.every(
    ({ hexes }) =>
      hexes.length < 3 || new Set(hexes.map((h) => gardens[h]?.good)).size > 1,
  ) &&
  ([0, 1, 2, 3, 4] as const).every((good) => {
    const average = averageDots(gardens, good);
    return average >= FAIR.from && average <= FAIR.to;
  });

/** Lays an island by the book: gardens and coast shuffled, numbers in order from any corner. */
export function layBoard(rng: Rng, balanced: boolean): Board {
  for (;;) {
    const gardens = numbered(rng.shuffle(GARDENS), rng.int(6));
    if (balanced && !isBalanced(gardens)) continue;
    return { gardens, harbours: harboursOf(rng.shuffle([...COASTS.keys()])) };
  }
}
