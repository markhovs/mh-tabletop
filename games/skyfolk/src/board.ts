import type { Rng } from '@mh-tabletop/platform';

import { type Box, boxFor, COASTS, dots } from './content';
import { landOf } from './land';
import type { Board, Garden, Good, Harbour } from './types';

/** The order of the pieces of coast, long and short. */
export type Order = Record<'long' | 'short', readonly number[]>;

/** The harbours of an island whose coast is put together in this order. */
export function harboursOf(
  gardens: readonly unknown[],
  { coast }: Pick<Box, 'coast'>,
  order: Order,
): Harbour[] {
  const land = landOf({ gardens });
  const next = { long: 0, short: 0 };
  let from = 0;
  return coast.flatMap((kind) => {
    const { length, pieces } = COASTS[kind];
    const start = from;
    from += length;
    return (pieces[order[kind][next[kind]++] ?? -1] ?? []).map(({ edge, good }) => ({
      edge: land.coast[start + edge] ?? 0,
      good,
    }));
  });
}

/** Puts the numbers on the gardens in their order, from a corner inwards, past the Hollow Isles. */
export function numbered(
  goods: readonly (Good | null)[],
  { numbers }: Pick<Box, 'numbers'>,
  corner: number,
): Garden[] {
  const gardens: Garden[] = goods.map((good) => ({ good, number: null }));
  let next = 0;
  for (const hex of landOf({ gardens }).inwards[corner] ?? []) {
    const garden = gardens[hex];
    if (garden !== undefined && garden.good !== null)
      garden.number = numbers[next++] ?? null;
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
  landOf({ gardens }).corners.every(
    ({ hexes }) =>
      hexes.length < 3 || new Set(hexes.map((h) => gardens[h]?.good)).size > 1,
  ) &&
  ([0, 1, 2, 3, 4] as const).every((good) => {
    const average = averageDots(gardens, good);
    return average >= FAIR.from && average <= FAIR.to;
  });

/** Lays an island by the book: gardens and coast shuffled, numbers in order from any corner. */
export function layBoard(rng: Rng, balanced: boolean, players: number): Board {
  const box = boxFor(players);
  const mixed = (kind: 'long' | 'short') => rng.shuffle([...COASTS[kind].pieces.keys()]);
  for (;;) {
    const gardens = numbered(rng.shuffle(box.gardens), box, rng.int(6));
    if (balanced && !isBalanced(gardens)) continue;
    const order = { long: mixed('long'), short: mixed('short') };
    return { gardens, harbours: harboursOf(gardens, box, order) };
  }
}
