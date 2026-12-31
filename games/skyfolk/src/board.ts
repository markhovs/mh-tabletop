import type { Rng } from '@mh-tabletop/platform';

import { type Box, boxFor, COASTS, dots, KITES } from './content';
import type { Mix, Side } from './content/plans';
import type { Land } from './land';
import { chartOf, gardenOf, hexAt, isLived, landOf } from './maps';
import type { Board, Garden, Gift, Good, Harbour, Hidden, MapId, Village } from './types';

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

/** The dots a good's gardens have on average, of those with a number. */
export function averageDots(gardens: readonly Garden[], good: Good): number {
  const own = gardens.filter((g) => g.good === good && g.number !== null);
  return own.reduce((sum, g) => sum + dots(g.number), 0) / own.length;
}

const FAIR = { from: 2.5, to: 4 };

/** No three matching gardens meet, and every good has fair numbers. */
export const isBalanced = (gardens: readonly Garden[], map?: MapId): boolean =>
  landOf(map === undefined ? { gardens } : { gardens, map }).corners.every(
    ({ hexes }) => {
      const [good, ...others] = hexes.map((h) => gardens[h]?.good ?? null);
      return hexes.length < 3 || good === null || others.some((other) => other !== good);
    },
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

export interface Laid {
  board: Board;
  /** Where the storm begins; `null` over a Hollow Isle, and -1 where there is none. */
  storm: number | null;
  /** `null` where there is none. */
  raider: number | null;
  /** What is still to come, the next at the end. */
  hidden: Hidden;
  /** What lies at the small islands, on a map that has such things. */
  gifts?: Record<number, Gift>;
  villages?: Record<number, Village>;
}

/** As it is drawn, or laid anew in any way, or a balanced one. */
export type How = 'first' | 'free' | 'balanced';

/** The ways to lay a map that differ from each other; none when its gardens never change. */
export function waysToLay(map: MapId): readonly How[] {
  const { plan, places } = chartOf(map);
  if (plan.loose !== undefined || places.includes('m')) return ['free', 'balanced'];
  return plan.mix === undefined ? [] : ['free', 'balanced', 'first'];
}

const isRed = (number: number | null) => number === 6 || number === 8;
const isLow = (number: number) => number < 4 || number > 10;
const isLoud = (number: number) => isRed(number) || number === 5 || number === 9;

/**
 * Deals numbers to gardens as the plan wants them: first those that can't lie
 * everywhere. Nothing when that doesn't work out.
 */
function deal(
  rng: Rng,
  land: Land,
  gardens: readonly Garden[],
  hexes: readonly number[],
  numbers: readonly number[],
  { crowded, fair, modest, quiet = [], mild = [] }: Mix,
): Garden[] | null {
  const dealt = [...gardens];
  const calm = new Set(quiet.map((spot) => hexAt({ land }, spot)));
  const redless = new Set(mild.map((spot) => hexAt({ land }, spot)));
  const free = new Set(
    hexes.filter((hex) => gardens[hex]?.good !== null || gardens[hex]?.kind === 'golden'),
  );
  const fits = (number: number, hex: number): boolean => {
    const garden = dealt[hex];
    if (calm.has(hex) && isLoud(number)) return false;
    if (isRed(number)) {
      if (redless.has(hex)) return false;
      if (modest && garden?.kind === 'golden') return false;
      const around = land.hexes[hex]?.edges.flatMap((e) => land.edges[e]?.hexes ?? []);
      return crowded || !around?.some((h) => isRed(dealt[h]?.number ?? null));
    }
    return !(fair && isLow(number) && (garden?.good === 0 || garden?.good === 2));
  };
  const rank = (number: number) => (isRed(number) ? 0 : isLow(number) ? 1 : 2);
  for (const number of numbers.toSorted((a, b) => rank(a) - rank(b))) {
    const places = [...free].filter((hex) => fits(number, hex));
    const hex = places[places.length === 0 ? 0 : rng.int(places.length)];
    const garden = hex === undefined ? undefined : dealt[hex];
    if (hex === undefined || garden === undefined) return null;
    free.delete(hex);
    dealt[hex] = { ...garden, number };
  }
  return dealt;
}

/** The gardens of a map, laid anew where its plan allows it; nothing when it doesn't work out. */
function gardensFor(rng: Rng, map: MapId, how: How): Garden[] | null {
  const { plan, land, places, regions } = chartOf(map);
  const { mix, loose } = plan;
  if (loose !== undefined) {
    const kinds = rng.shuffle(loose.places.flatMap(([p, n]) => Array<string>(n).fill(p)));
    const gardens = places.map((place, hex) => gardenOf(kinds[hex] ?? place));
    return deal(rng, land, gardens, [...gardens.keys()], loose.numbers, { modest: true });
  }
  const gardens = places.map(gardenOf);
  if (places.includes('m')) {
    // The main island is laid like the one that five or six have anyway.
    const island = layBoard(rng, how === 'balanced', 6).gardens.values();
    return gardens.map((garden, hex) =>
      places[hex] === 'm' ? (island.next().value ?? garden) : garden,
    );
  }
  if (mix === undefined || how === 'first') return gardens;
  const ground = [...gardens.keys()].filter((hex) =>
    isLived({ gardens, harbours: [], map }, hex),
  );
  const main = ground.filter((hex) => regions?.[hex] === 'a');
  const others = ground.filter((hex) => ![null, undefined, 'a'].includes(regions?.[hex]));
  const grows = (hex: number) => gardens[hex]?.number !== null;
  const groups = mix.apart ? [main, others] : [mix.main ? main.filter(grows) : ground];
  const numbers = groups.map((group) => group.flatMap((h) => gardens[h]?.number ?? []));
  for (const group of groups) {
    const kinds = rng.shuffle(group.flatMap((hex) => gardens[hex] ?? [])).values();
    for (const hex of group)
      gardens[hex] = { good: null, ...kinds.next().value, number: null };
  }
  return groups.reduce<Garden[] | null>(
    (dealt, group, i) => dealt && deal(rng, land, dealt, group, numbers[i] ?? [], mix),
    gardens,
  );
}

/** The lanterns and cards of a map, and the harbours that lie there with them. */
const giftsOf = (
  { lanterns, cards }: { lanterns: readonly Side[]; cards: readonly Side[] },
  harbours: readonly Harbour[],
  edgeOf: (side: Side) => number,
): Record<number, Gift> =>
  Object.fromEntries<Gift>([
    ...lanterns.map((side) => [edgeOf(side), { kind: 'lantern' }] as const),
    ...cards.map((side) => [edgeOf(side), { kind: 'card' }] as const),
    ...harbours.map(({ edge, good }) => [edge, { kind: 'harbour', good }] as const),
  ]);

/** Lays a map by the book. */
export function layMap(rng: Rng, map: MapId, how: How): Laid {
  const chart = chartOf(map);
  const { plan, land, starts } = chart;
  let gardens = gardensFor(rng, map, how);
  const fair = how === 'balanced' && (plan.mix ?? plan.loose) !== undefined;
  while (gardens === null || (fair && !isBalanced(gardens, map)))
    gardens = gardensFor(rng, map, how);
  const goods = plan.harbours.map(([, , , good]) => good);
  const trades =
    plan.shuffled || (plan.mix !== undefined && how !== 'first')
      ? rng.shuffle(goods)
      : goods;
  const { hidden, loose, lost, villages } = plan;
  const storm = plan.choice && how !== 'first' ? 'twelve' : plan.storm;
  const hexOf = (row: number, place: number) => land.hexes[(starts[row] ?? 0) + place];
  const edgeOf = ([row, place, side]: Side) => hexOf(row, place)?.edges[side] ?? 0;
  const harbours = plan.harbours.map(([row, place, side], i) => ({
    edge: edgeOf([row, place, side]),
    good: trades[i] ?? null,
  }));
  return {
    board: { gardens, harbours: lost === undefined ? harbours : [], map },
    ...(lost === undefined ? {} : { gifts: giftsOf(lost, harbours, edgeOf) }),
    ...(villages === undefined
      ? {}
      : {
          villages: Object.fromEntries(
            villages.flatMap(([row, place, top, bottom]) => {
              const { corners = [] } = hexOf(row, place) ?? {};
              return [
                [corners[0] ?? 0, { number: top, left: KITES.each, with: [] }],
                [corners[3] ?? 0, { number: bottom, left: KITES.each, with: [] }],
              ];
            }),
          ),
        }),
    storm:
      storm === 'hollow'
        ? null
        : storm === 'none'
          ? -1
          : storm === 'twelve'
            ? gardens.findIndex(({ number }) => number === 12)
            : hexAt(chart, storm),
    raider: plan.raider === null ? null : hexAt(chart, plan.raider),
    hidden: {
      places: rng.shuffle(hidden?.places.split(' ') ?? []).map(gardenOf),
      numbers: rng.shuffle(hidden?.numbers ?? []),
      ...(loose === undefined ? {} : { harbours: rng.shuffle(loose.harbours) }),
    },
  };
}
