import { createRng } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { type How, isBalanced, layMap, waysToLay } from './board';
import { PLANS } from './content/plans';
import { firstCorners, freeEdgesAt, harbourPlaces } from './island';
import { isOpen } from './lines';
import { chartOf, gardenOf, hexAt, isGround, isMixed, regionsOf } from './maps';
import { skyfolk } from './rules';
import type { Garden, Good, MapId } from './types';

const MAPS = Object.keys(PLANS) as MapId[];
const lay = (map: MapId, how: How = 'free', seed = 'lay') =>
  layMap(createRng(`${seed}-${map}`), map, how);
const names = (count: number) => Array.from({ length: count }, (_, i) => `p${i + 1}`);

/** Open sky, golden, amber, bloomwood, silk, sunseed, skyglass, Hollow Isles. */
const kindsOf = (gardens: readonly Garden[]): number[] => {
  const of = (is: (garden: Garden) => boolean) => gardens.filter(is).length;
  const good = (g: Good) => of((garden) => garden.good === g);
  return [
    of(({ kind }) => kind === 'sky'),
    of(({ kind }) => kind === 'golden'),
    good(1),
    good(0),
    good(2),
    good(3),
    good(4),
    of((garden) => garden.good === null && garden.kind === undefined),
  ];
};
/** How many there are of every number from 2 to 12. */
const spread = (numbers: readonly (number | null)[]): number[] =>
  [2, 3, 4, 5, 6, 8, 9, 10, 11, 12].map((n) => numbers.filter((m) => m === n).length);

const isRed = (number: number | null | undefined) => number === 6 || number === 8;

describe('what every map is made of', () => {
  // As counted in the book; the sky of the two hexes at the ends of the middle row comes on top.
  const BOX: [MapId, kinds: number[], numbers: number[], own: number, any: number][] = [
    ['shores-3', [13, 2, 4, 3, 5, 4, 4, 0], [1, 2, 3, 3, 2, 3, 2, 3, 2, 1], 5, 3],
    ['shores-4', [14, 2, 5, 5, 5, 5, 5, 1], [2, 3, 3, 3, 3, 3, 3, 3, 3, 1], 5, 4],
    ['shores-6', [16, 3, 7, 7, 7, 7, 7, 2], [3, 4, 4, 4, 4, 4, 4, 4, 4, 3], 6, 5],
    ['islands-3', [15, 0, 4, 4, 4, 4, 4, 0], [1, 2, 2, 3, 2, 2, 3, 2, 2, 1], 5, 4],
    ['islands-4', [12, 0, 4, 5, 5, 5, 4, 0], [1, 2, 3, 3, 2, 2, 3, 3, 3, 1], 5, 4],
    ['islands-6', [24, 0, 6, 7, 7, 6, 6, 0], [2, 3, 4, 4, 4, 3, 4, 4, 2, 2], 6, 5],
    ['fog-3', [16, 0, 2, 4, 4, 2, 2, 0], [0, 1, 1, 2, 2, 2, 2, 1, 2, 1], 5, 3],
    ['fog-4', [13, 0, 3, 4, 4, 3, 3, 0], [1, 2, 2, 2, 2, 2, 2, 2, 1, 1], 5, 4],
    ['fog-6', [14, 0, 5, 5, 5, 5, 4, 0], [1, 2, 3, 2, 3, 3, 3, 3, 2, 2], 6, 5],
    ['desert-3', [10, 2, 3, 5, 4, 4, 4, 3], [1, 2, 3, 3, 3, 3, 3, 2, 1, 1], 5, 3],
    ['desert-4', [12, 2, 5, 5, 5, 5, 5, 3], [1, 3, 3, 3, 3, 3, 3, 3, 3, 2], 5, 4],
    ['desert-6', [20, 3, 7, 7, 7, 7, 7, 5], [3, 4, 4, 4, 4, 4, 4, 4, 4, 3], 6, 5],
    ['world-4', [19, 0, 4, 5, 5, 5, 4, 0], [1, 3, 3, 3, 2, 2, 3, 3, 2, 1], 5, 5],
    ['world-6', [21, 4, 7, 7, 7, 7, 7, 3], [2, 3, 4, 5, 5, 5, 5, 4, 4, 2], 6, 5],
    ['lanterns-4', [19, 2, 5, 5, 5, 5, 5, 3], [1, 2, 2, 2, 2, 2, 2, 2, 2, 1], 5, 1],
    ['lanterns-6', [22, 3, 7, 7, 7, 7, 6, 4], [1, 4, 4, 4, 3, 3, 3, 3, 3, 1], 5, 3],
    // With the numbers of the villages.
    ['kites-4', [18, 2, 3, 4, 4, 5, 4, 2], [2, 3, 3, 3, 3, 3, 3, 3, 3, 2], 5, 4],
    ['kites-6', [24, 2, 4, 6, 5, 6, 5, 4], [3, 4, 4, 4, 4, 4, 4, 4, 4, 3], 6, 5],
    ['roost-4', [19, 2, 5, 5, 5, 5, 5, 3], [1, 2, 3, 3, 3, 3, 3, 3, 2, 1], 5, 3],
    ['roost-6', [26, 4, 4, 6, 6, 5, 7, 5], [1, 4, 4, 4, 4, 4, 3, 3, 4, 1], 5, 4],
    ['wonders-4', [19, 2, 5, 5, 5, 5, 5, 3], [2, 3, 3, 3, 3, 3, 3, 3, 3, 1], 5, 4],
    ['wonders-6', [24, 3, 6, 7, 7, 6, 6, 4], [2, 3, 4, 4, 4, 4, 4, 4, 4, 2], 6, 5],
  ];

  it('covers all of them', () => {
    expect(BOX.map(([map]) => map).toSorted()).toEqual(MAPS.toSorted());
  });

  it.each(BOX)(
    'is right for %s, drawn and laid anew',
    (map, kinds, numbers, own, any) => {
      for (const how of ['first', 'free', 'balanced'] as const) {
        const { board, hidden, gifts = {}, villages = {} } = lay(map, how);
        const [sky = 0, ...others] = kinds;
        expect(kindsOf(board.gardens)).toEqual([sky + 2, ...others]);
        expect(
          spread([
            ...board.gardens.map(({ number }) => number),
            ...Object.values(villages).map(({ number }) => number),
          ]),
        ).toEqual(numbers);
        const trades = [
          ...Object.values(gifts).flatMap((gift) =>
            gift.kind === 'harbour' ? [gift.good] : [],
          ),
          ...board.harbours.map(({ good }) => good),
          ...(hidden.harbours ?? []),
        ];
        expect(trades.filter((good) => good !== null)).toHaveLength(own);
        expect(new Set(trades).size).toBe(6);
        expect(trades.filter((good) => good === null)).toHaveLength(any);
      }
    },
  );

  it.each([
    ['fog-3', [2, 2, 2, 1, 1, 2, 2, 0], [0, 2, 1, 1, 1, 1, 1, 1, 1, 1]],
    ['fog-4', [2, 2, 2, 1, 1, 2, 2, 0], [0, 1, 1, 1, 1, 1, 1, 1, 2, 1]],
    ['fog-6', [3, 3, 2, 2, 2, 2, 3, 1], [2, 2, 1, 2, 1, 1, 1, 1, 2, 1]],
  ] as const)(
    'hides the right gardens behind the clouds of %s',
    (map, kinds, numbers) => {
      const { board, hidden } = lay(map);
      expect(kindsOf(hidden.places)).toEqual(kinds);
      expect(spread(hidden.numbers)).toEqual(numbers);
      expect(board.gardens.filter(({ kind }) => kind === 'clouds')).toHaveLength(
        hidden.places.length,
      );
    },
  );
});

describe.each(MAPS)('%s', (map) => {
  const { land, plan, places, regions } = chartOf(map);

  it('has the regions and places of its rows', () => {
    if (plan.regions !== null)
      expect(plan.regions.map((row) => row.split(' ').length)).toEqual(
        plan.rows.map((row) => row.split(' ').length),
      );
    regions?.forEach((region, hex) => {
      if (region !== null) expect(places[hex]).not.toMatch(/^[~?#]/);
    });
    // Whatever grows belongs to an island.
    regions?.forEach((region, hex) => {
      if (/^[GFHPWMm]/.test(places[hex] ?? '')) expect(region).not.toBeNull();
    });
  });

  it('has its harbours on the coast, none beside another', () => {
    const { board } = lay(map);
    const ends = board.harbours.flatMap(({ edge }) => land.edges[edge]?.ends ?? []);
    expect(new Set(ends).size).toBe(ends.length);
    for (const { edge } of board.harbours) {
      const { hexes = [] } = land.edges[edge] ?? {};
      expect(hexes.filter((hex) => isGround(board, hex))).toHaveLength(1);
    }
  });

  it('begins with the storm and the raider in their places', () => {
    const { board, storm, raider } = lay(map);
    if (plan.raider === null) expect(raider).toBeNull();
    else expect(['sky', 'edge']).toContain(board.gardens[raider ?? -1]?.kind);
    if (plan.storm === 'none') {
      expect(storm).toBe(-1);
      return;
    }
    if (plan.storm === 'twelve') expect(board.gardens[storm ?? -1]?.number).toBe(12);
    if (storm === null)
      expect(board.gardens.some((g) => g.good === null && g.kind === undefined)).toBe(
        true,
      );
    else expect(['sky', 'clouds', 'golden']).not.toContain(board.gardens[storm]?.kind);
  });

  it('has room for the first cottages, and nothing flies beyond its edge', () => {
    const { board, raider } = lay(map);
    const s = { board, bridges: {}, homes: {}, airships: {}, raider };
    expect(firstCorners(s).length).toBeGreaterThan(20);
    for (const corner of firstCorners(s))
      expect(freeEdgesAt(s, corner, 'p1').length).toBeGreaterThan(0);
    land.edges.forEach(({ hexes }, edge) => {
      if (hexes.every((hex) => places[hex] === '#')) expect(isOpen(s, edge)).toBe(false);
    });
  });

  it('is laid anew by its rules', () => {
    for (let i = 0; i < 25; i++) {
      const { board } = lay(map, 'free', `anew-${i}`);
      const { gardens } = board;
      if (isMixed(map, true) !== isMixed(map, false) || plan.loose !== undefined)
        for (const { hexes } of land.edges) {
          const [a = -1, b = -1] = hexes;
          if (!plan.mix?.crowded)
            expect(isRed(gardens[a]?.number) && isRed(gardens[b]?.number)).toBe(false);
        }
      for (const { good, kind, number } of gardens) {
        if ((plan.mix?.modest || plan.loose) && kind === 'golden')
          expect(isRed(number)).toBe(false);
        if (plan.mix?.fair && (good === 0 || good === 2))
          expect([2, 3, 11, 12]).not.toContain(number);
      }
      // The open sky, the clouds and the Hollows of a drawn map stay where they are.
      if (plan.loose === undefined)
        places.forEach((place, hex) => {
          if (/^[~?#]/.test(place)) expect(gardens[hex]?.good).toBeNull();
          if (map.startsWith('desert') && place === 'D')
            expect(gardens[hex]).toEqual({ good: null, number: null });
        });
      const calm = plan.mix?.mild?.map((spot) => hexAt({ land }, spot)) ?? [];
      for (const hex of calm) expect(isRed(gardens[hex]?.number)).toBe(false);
      // Only the main island is laid anew, around Hollows that stay.
      if (plan.mix?.main)
        places.forEach((place, hex) => {
          if (regions?.[hex] !== 'a' || place === 'D')
            expect(gardens[hex]).toEqual(gardenOf(place));
        });
    }
  });

  it('comes out differently just when it should', () => {
    for (const how of ['first', 'free'] as const) {
      const all = Array.from({ length: 5 }, (_, i) =>
        JSON.stringify([
          lay(map, how, `other-${i}`).board,
          lay(map, how, `other-${i}`).gifts,
        ]),
      );
      expect(new Set(all).size > 1).toBe(isMixed(map, how === 'first'));
    }
  });
});

it('keeps the gardens of the main island and of the others apart', () => {
  for (const map of ['shores-3', 'shores-4', 'desert-3', 'desert-4'] as const) {
    const { regions } = chartOf(map);
    const main = (how: How, seed: string) =>
      lay(map, how, seed)
        .board.gardens.filter((_, hex) => regions?.[hex] === 'a')
        .map(({ good, kind }) => `${good}${kind}`)
        .toSorted();
    expect(main('free', 'one')).toEqual(main('first', 'two'));
  }
});

it('never opens two clouds with one bridge or airship once everyone has begun', () => {
  for (const map of ['fog-3', 'fog-4', 'fog-6'] as const) {
    const { land, places } = chartOf(map);
    const clouds = (corner: number) =>
      (land.corners[corner]?.hexes ?? []).filter((hex) => places[hex] === '?');
    for (const { ends, hexes } of land.edges) {
      if (hexes.some((hex) => places[hex] === '?')) continue;
      // What it starts from has opened everything around it. Only a first bridge starts
      // where nothing did: at a cottage on land that was found.
      const [a, b] = ends.map(clouds);
      expect(a?.filter((hex) => !b?.includes(hex)).length).toBeLessThanOrEqual(1);
      expect(b?.filter((hex) => !a?.includes(hex)).length).toBeLessThanOrEqual(1);
    }
  }
});

it('can be balanced where it is laid anew', () => {
  for (const map of [
    ...(['shores-3', 'islands-4', 'fog-4', 'desert-4', 'world-6'] as const),
    ...(['lanterns-4', 'kites-4', 'wonders-4', 'wonders-6'] as const),
  ])
    expect(isBalanced(lay(map, 'balanced').board.gardens, map)).toBe(true);
});

it('counts gardens side by side as one island where the map has no names for them', () => {
  const islands = (map: MapId) =>
    new Set(regionsOf(lay(map).board).filter((region) => region !== null)).size;
  expect(islands('islands-3')).toBe(4);
  expect(islands('islands-4')).toBe(4);
  expect(islands('islands-6')).toBe(6);
  expect(islands('shores-3')).toBe(4);
  expect(islands('desert-3')).toBe(5);
  expect(islands('desert-4')).toBe(5);
  expect(islands('desert-6')).toBe(7);
});

describe('the unknown sky', () => {
  it('has its harbours placed by everyone in turn, before the first cottages', () => {
    let s = skyfolk.create(names(3), 'harbours', { map: 'world' });
    const act = (p: string, intent: Parameters<typeof skyfolk.apply>[2]) => {
      const next = skyfolk.apply(s, p, intent);
      if (!next.ok) throw new Error(next.error.message);
      s = next.state;
    };
    act('p1', { type: 'begin' });
    while (s.step.kind === 'first')
      for (const p of skyfolk.activePlayers(s)) act(p, { type: 'roll' });
    const first = s.turn;
    const order: string[] = [];
    while (s.step.kind === 'harbour') {
      order.push(s.turn);
      const { good, left } = s.step;
      expect(left).toBe(9 - s.board.harbours.length);
      // What comes next stays unknown.
      expect(JSON.stringify(skyfolk.viewFor(s, s.turn))).not.toContain('hidden');
      const [at = -1] = harbourPlaces(s);
      act(s.turn, { type: 'place', at });
      expect(s.board.harbours.at(-1)).toEqual({ edge: at, good });
      expect(harbourPlaces(s)).not.toContain(at);
    }
    const from = names(3).indexOf(first);
    expect(order).toEqual(
      Array.from({ length: 10 }, (_, i) => names(3)[(from + i) % 3] ?? ''),
    );
    expect(s.step).toEqual({ kind: 'cottage', placed: 0 });
    expect(s.turn).toBe(first);
  });
});

it('asks for goods of the golden gardens beside the second cottage', () => {
  const start = skyfolk.create(names(6), 'gold', { map: 'world' });
  const { land } = chartOf('world-6');
  const at = land.corners.findIndex(
    ({ hexes }) =>
      hexes.filter((h) => start.board.gardens[h]?.kind === 'golden').length === 1,
  );
  const placing = (placed: number) => {
    const s = { ...start, turn: 'p1', step: { kind: 'cottage' as const, placed } };
    const next = skyfolk.apply(s, 'p1', { type: 'place', at });
    if (!next.ok) throw new Error(next.error.message);
    return next.state.step;
  };
  expect(placing(0)).toEqual({ kind: 'bridge', placed: 0, from: at });
  expect(placing(6)).toMatchObject({
    kind: 'golden',
    owes: { p1: 1 },
    next: { kind: 'bridge', placed: 6, from: at },
  });
});

it('lays a map again only when that changes something', () => {
  const fixed = skyfolk.create(names(4), 'same', { map: 'islands', board: 'first' });
  expect(fixed.step).toEqual({ kind: 'board', fixed: true });
  expect(skyfolk.apply(fixed, 'p1', { type: 'again' }).ok).toBe(false);
  const mixed = skyfolk.create(names(4), 'same', { map: 'islands' });
  const again = skyfolk.apply(mixed, 'p1', { type: 'again' });
  expect(again.ok && again.state.board).not.toEqual(mixed.board);
});

it.each(MAPS)('offers for %s only the ways to lay it that differ', (map) => {
  const seeds = Array.from({ length: 8 }, (_, i) => `way-${i}`);
  const gardens = (how: How) =>
    seeds.map((seed) => JSON.stringify(lay(map, how, seed).board.gardens));
  const changes = (how: How) => new Set(gardens(how)).size > 1;
  const ways = waysToLay(map);
  expect(ways.includes('free')).toBe(changes('free'));
  expect(ways.includes('balanced')).toBe(changes('balanced'));
  // As it is drawn is a choice of its own where anything else is.
  expect(ways.includes('first')).toBe(!changes('first') && changes('free'));
  if (!ways.includes('first')) expect(gardens('first')).toEqual(gardens('free'));
});
