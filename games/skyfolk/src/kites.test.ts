import { createRng } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { layMap } from './board';
import { placesFor } from './island';
import { autoMove } from './legal';
import { chartOf } from './maps';
import { skyfolk } from './rules';
import { openPoints } from './state';
import { Game } from './testing';
import type { Goods, SkyfolkState, Village } from './types';

type Given = NonNullable<ConstructorParameters<typeof Game>[0]>;
type At = readonly [row: number, place: number, side: number];

const CHART = chartOf('kites-4');
const hex = (row: number, place: number) => (CHART.starts[row] ?? 0) + place;
const edge = ([row, place, side]: At) =>
  CHART.land.hexes[hex(row, place)]?.edges[side] ?? -1;
const corner = ([row, place, side]: At) =>
  CHART.land.hexes[hex(row, place)]?.corners[side] ?? -1;

const names = (count: number) => Array.from({ length: count }, (_, i) => `p${i + 1}`);
const drawn = skyfolk.create(names(4), 'kites', { map: 'kites', board: 'first' });

function on(given: Given = {}) {
  const { board, storm, raider, hidden, villages, kites, spare } = drawn;
  if (!raider || !hidden || !villages || !kites || spare === undefined)
    throw new Error('not there');
  return new Game({
    ...{ board, storm, raider, hidden, villages, kites, spare },
    ...given,
    count: 4,
  });
}
const by = (p: string, ...edges: number[]) =>
  Object.fromEntries(edges.map((at) => [at, p]));
const has = (p1: number, p2 = 0, p3 = 0, p4 = 0) => ({ p1, p2, p3, p4 });

/** One airship from this home on the coast to the village of 10. */
const HOME = corner([1, 1, 3]);
const TEN = corner([3, 1, 0]);
const LINK = edge([2, 1, 4]);
const NINE = corner([3, 1, 3]);
/** The villages of the island as they are, but one of them changed. */
const village = (at: number, change: Partial<Village>) => {
  const villages = drawn.villages ?? {};
  const { [at]: known } = villages;
  if (known === undefined) throw new Error('no village');
  return { ...villages, [at]: { ...known, ...change } };
};
const RICH: Goods = [3, 3, 3, 3, 3];
const fly = (at: number) => ({ type: 'build', what: 'airship', at }) as const;

describe('the villages', () => {
  it('are eight with 5 kites each, twelve for five or six, and 10 kites are spare', () => {
    for (const [count, all] of [
      [3, 8],
      [4, 8],
      [5, 12],
      [6, 12],
    ] as const) {
      const s = skyfolk.create(names(count), 'count', { map: 'kites' });
      const villages = Object.values(s.villages ?? {});
      expect(villages).toHaveLength(all);
      for (const known of villages) expect(known).toMatchObject({ left: 5, with: [] });
      expect(s.spare).toBe(10);
      expect(s.kites).toEqual(Object.fromEntries(names(count).map((p) => [p, 0])));
    }
  });

  it('stand at the top and bottom of the small islands, where nobody else may live', () => {
    for (const map of ['kites-4', 'kites-6'] as const) {
      const { land, places } = chartOf(map);
      const { villages = {} } = layMap(createRng(map), map, 'first');
      for (const at of Object.keys(villages).map(Number)) {
        const ground = (land.corners[at]?.hexes ?? []).filter(
          (h) => !/^[~#]/.test(places[h] ?? ''),
        );
        expect(ground).toHaveLength(1);
        expect(places[ground[0] ?? -1]).toMatch(/^[GD]$/);
      }
    }
    const game = on({ airships: by('p1', LINK), cottages: { p1: [HOME] } });
    expect(placesFor(game.state, 'p1', 'cottage')).toEqual([]);
  });

  it('give a kite at once to whoever connects a home to them', () => {
    const game = on({ cottages: { p1: [HOME] }, hands: { p1: RICH } });
    game.do('p1', fly(LINK));
    expect(game.state.villages?.[TEN]).toEqual({ number: 10, left: 4, with: ['p1'] });
    expect(game.state.kites).toEqual(has(1));
    expect(game.state.happened.at(-1)).toEqual({
      type: 'village',
      by: 'p1',
      at: TEN,
      kite: true,
    });
  });

  it('give nothing when they are empty, but the line is still closed', () => {
    const game = on({
      cottages: { p1: [HOME] },
      hands: { p1: RICH },
      villages: village(TEN, { left: 0 }),
    });
    game.do('p1', fly(LINK));
    expect(game.state.kites).toEqual(has(0));
    expect(game.state.spare).toBe(10);
    expect(game.state.villages?.[TEN]?.with).toEqual(['p1']);
    game.state = { ...game.state, fleet: { built: [], moved: false } };
    expect(
      skyfolk.legalIntents(game.state, 'p1').filter(({ type }) => type === 'sail'),
    ).toEqual([]);
  });

  it('are not connected past the home of someone else', () => {
    // From a home further along the coast, by the corner where a rival lives.
    const far = corner([1, 1, 2]);
    const coast = edge([1, 1, 2]);
    const game = on({
      cottages: { p1: [far], p2: [HOME] },
      airships: by('p1', coast, LINK),
      hands: { p1: RICH },
    });
    game.do('p1', { type: 'build', what: 'bridge', at: edge([1, 1, 1]) });
    expect(game.state.villages?.[TEN]?.with).toEqual([]);
  });

  it('can be connected with the first airship', () => {
    const game = on({
      cottages: { p1: [HOME] },
      step: { kind: 'bridge', placed: 0, from: HOME },
      turns: 0,
    });
    game.do('p1', { type: 'place', at: LINK, airship: true });
    expect(game.state.kites).toEqual(has(1));
  });
});

describe('a roll', () => {
  const friends = (left: number, spare: number, ...with_: string[]) =>
    on({
      step: { kind: 'roll' },
      rolled: false,
      villages: village(TEN, { left, with: with_ }),
      spare,
    }).roll('p1', 10).state;

  it('brings a kite to everyone the village knows', () => {
    const s = friends(4, 10, 'p1', 'p3');
    expect(s.kites).toEqual(has(1, 0, 1));
    expect([s.villages?.[TEN]?.left, s.spare]).toEqual([2, 10]);
    expect(s.happened.at(-1)).toEqual({
      type: 'kites',
      from: [{ at: TEN, to: ['p1', 'p3'], spare: 0 }],
      short: [],
    });
  });

  it('takes from the spare ones what the village lacks', () => {
    const s = friends(1, 10, 'p1', 'p2', 'p3');
    expect(s.kites).toEqual(has(1, 1, 1));
    expect([s.villages?.[TEN]?.left, s.spare]).toEqual([0, 8]);
  });

  it('gives nobody one when there are too few for all', () => {
    const s = friends(1, 1, 'p1', 'p2', 'p3');
    expect(s.kites).toEqual(has(0));
    expect([s.villages?.[TEN]?.left, s.spare]).toEqual([1, 1]);
    expect(s.happened.at(-1)).toEqual({ type: 'kites', from: [], short: [TEN] });
  });

  it('brings nothing from an empty village, not even spare kites', () => {
    const s = friends(0, 10, 'p1');
    expect([s.kites, s.spare]).toEqual([has(0), 10]);
    expect(s.happened.some(({ type }) => type === 'kites')).toBe(false);
  });
});

it('makes a point of every two kites', () => {
  const points = (p1: number) => openPoints(on({ kites: has(p1) }).state, 'p1');
  expect([0, 1, 2, 3, 4, 7].map(points)).toEqual([0, 0, 1, 1, 2, 3]);
});

it('has no longest route', () => {
  const game = on({
    cottages: { p1: [corner([0, 0, 1])] },
    bridges: {
      p1: [
        edge([0, 0, 1]),
        edge([0, 0, 2]),
        edge([1, 0, 1]),
        edge([1, 0, 2]),
        edge([1, 0, 3]),
      ],
    },
    hands: { p1: RICH },
  });
  game.do('p1', { type: 'build', what: 'bridge', at: edge([0, 0, 0]) });
  expect(game.state.route).toBeNull();
});

it('keeps an airship in place that joins a home and a village, but not one beyond', () => {
  const beyond = edge([3, 1, 5]);
  const game = on({
    cottages: { p1: [HOME] },
    airships: by('p1', LINK, beyond),
    villages: village(TEN, { with: ['p1'] }),
  });
  const from = skyfolk
    .legalIntents(game.state, 'p1')
    .flatMap((intent) => (intent.type === 'sail' ? [intent.from] : []));
  expect(new Set(from)).toEqual(new Set([beyond]));
});

describe('the first homes', () => {
  /** Everyone places by what the empty seats would do. */
  const begin = (count: number) => {
    let s: SkyfolkState = {
      ...skyfolk.create(names(count), 'three', { map: 'kites' }),
      turn: 'p2',
      step: { kind: 'cottage', placed: 0 },
    };
    const order: string[] = [];
    const goods: number[] = [];
    while (s.turns === 0) {
      if (s.step.kind === 'cottage') order.push(s.turn);
      const next = skyfolk.apply(s, s.turn, autoMove(s, s.turn));
      if (!next.ok) throw new Error(next.error.message);
      s = next.state;
      goods.push(
        Object.values(s.hands)
          .flat()
          .reduce((a, b) => a + b),
      );
    }
    return { s, order, goods };
  };

  it('are three: round, back, and round again from the first player', () => {
    const { s, order } = begin(3);
    expect(order.join(' ')).toBe('p2 p3 p1 p1 p3 p2 p2 p3 p1');
    expect(s.turn).toBe('p2');
    expect(Object.keys(s.homes)).toHaveLength(9);
  });

  it('bring goods only with the third', () => {
    const { goods } = begin(4);
    expect(goods.slice(0, 16).every((held) => held === 0)).toBe(true);
    expect(goods.at(-1)).toBeGreaterThan(6);
  });

  it('are never on a small island', () => {
    const { s } = begin(6);
    const { land } = chartOf('kites-6');
    for (const at of Object.keys(s.homes).map(Number))
      expect(
        land.corners[at]?.hexes.some(
          (h) => (s.board.gardens[h]?.number ?? null) !== null,
        ),
      ).toBe(true);
  });
});

describe('the raider and the storm', () => {
  const target = hex(2, 1);
  const moving = (given: Given = {}) =>
    on({
      step: { kind: 'storm' },
      cottages: { p2: [HOME] },
      airships: by('p2', LINK),
      villages: village(NINE, { with: ['p1'] }),
      kites: has(0, 3),
      hands: { p2: [2, 0, 0, 0, 0] },
      ...given,
    });

  it('stay away from the small islands', () => {
    const game = moving();
    expect(game.refusal('p1', { type: 'storm', to: hex(3, 1) })).toBe('nowhere');
  });

  it('wait for a village before the raider moves', () => {
    const game = moving({ villages: village(TEN, { with: ['p2'] }) });
    expect(game.refusal('p1', { type: 'raid', to: target })).toBe('no_village');
    const legal = skyfolk.legalIntents(game.state, 'p1');
    expect(legal.some(({ type }) => type === 'raid')).toBe(false);
  });

  it('take a good or a kite, as the player likes', () => {
    const game = moving().do('p1', { type: 'raid', to: target });
    expect(game.step).toEqual({ kind: 'steal', from: ['p2'], kites: ['p2'] });
    expect(skyfolk.legalIntents(game.state, 'p1')).toEqual([
      { type: 'steal', from: 'p2' },
      { type: 'steal', from: 'p2', kite: true },
    ]);
    game.do('p1', { type: 'steal', from: 'p2', kite: true });
    expect(game.state.kites).toEqual(has(1, 2));
    expect(game.hand('p2')).toEqual([2, 0, 0, 0, 0]);
    expect(game.state.happened.at(-1)).toEqual({
      type: 'stolen',
      by: 'p1',
      from: 'p2',
      good: null,
      kite: true,
    });
    expect(game.step).toEqual({ kind: 'act' });
  });

  it('take the only thing there is without asking', () => {
    const poor = moving({ hands: {} }).do('p1', { type: 'raid', to: target });
    expect([poor.step.kind, poor.state.kites]).toEqual(['act', has(1, 2)]);
    const grounded = moving({ kites: has(0) }).do('p1', { type: 'raid', to: target });
    expect([grounded.step.kind, grounded.hand('p1')]).toEqual(['act', [1, 0, 0, 0, 0]]);
  });

  it('never take a kite with the storm, or from someone without one', () => {
    const game = moving().do('p1', { type: 'storm', to: hex(1, 1) });
    expect([game.step.kind, game.hand('p1')]).toEqual(['act', [1, 0, 0, 0, 0]]);
    const two = moving({
      airships: { ...by('p2', LINK), ...by('p3', edge([2, 1, 0])) },
      kites: has(0, 1),
    });
    two.do('p1', { type: 'raid', to: target });
    expect(two.step).toEqual({ kind: 'steal', from: ['p3', 'p2'], kites: ['p2'] });
    expect(two.refusal('p1', { type: 'steal', from: 'p3', kite: true })).toBe(
      'not_there',
    );
  });
});

describe('the end', () => {
  /** All but so many villages are empty, and the one of 10 has this many left. */
  const nearly = (others: number, left: number, given: Given = {}) => {
    const villages = Object.fromEntries(
      Object.entries(drawn.villages ?? {})
        .toSorted(([a]) => (Number(a) === TEN ? -1 : 0))
        .map(([at, known], i) => {
          if (Number(at) === TEN) return [at, { ...known, left, with: ['p1', 'p2'] }];
          return [at, { ...known, left: i <= others ? 2 : 0 }];
        }),
    );
    return on({ step: { kind: 'roll' }, rolled: false, villages, ...given });
  };

  it('comes at once when only 3 villages have kites left', () => {
    const game = nearly(3, 2, { kites: has(3, 5) }).roll('p1', 10);
    expect(game.step).toEqual({ kind: 'over', winner: 'p2', last: true });
    expect(game.state.happened.at(-1)).toEqual({ type: 'won', by: 'p2', last: true });
    expect(skyfolk.result(game.state)).toEqual({ winners: ['p2'] });
  });

  it('does not come while four have some', () => {
    expect(nearly(3, 3).roll('p1', 10).step.kind).toBe('act');
    expect(nearly(4, 2).roll('p1', 10).step.kind).toBe('act');
  });

  it('counts landmarks, and then whoever has more kites', () => {
    const landmark = nearly(3, 2, { kites: has(1, 3), cards: { p1: ['moon-gate'] } });
    // Two points each: the one with more kites wins.
    expect(landmark.roll('p1', 10).step).toMatchObject({ winner: 'p2' });
    const more = nearly(3, 2, {
      kites: has(1, 3),
      cards: { p1: ['moon-gate', 'star-dome'] },
    });
    expect(more.roll('p1', 10).step).toMatchObject({ winner: 'p1' });
  });

  it('is shared by those who have as many of both', () => {
    const game = nearly(3, 2, { kites: has(3, 3) }).roll('p1', 10);
    expect(game.step).toEqual({
      kind: 'over',
      winner: 'p1',
      winners: ['p1', 'p2'],
      last: true,
    });
    expect(skyfolk.result(game.state)).toEqual({ winners: ['p1', 'p2'] });
  });

  it('is won with 14 points before anyone counts the villages', () => {
    const game = nearly(3, 2, { kites: has(27, 40) }).roll('p1', 10);
    expect(game.step).toEqual({ kind: 'over', winner: 'p1' });
    expect(game.view('p1').goal).toBe(14);
  });

  it('comes in the middle of a turn too, with the last kite of a village', () => {
    const game = nearly(3, 1, {
      step: { kind: 'act' },
      rolled: true,
      cottages: { p1: [HOME] },
      hands: { p1: RICH },
    });
    const { villages = {} } = game.state;
    const { [TEN]: ten } = villages;
    if (ten === undefined) throw new Error('no village');
    game.state = {
      ...game.state,
      villages: { ...villages, [TEN]: { ...ten, with: [] } },
    };
    expect(game.do('p1', fly(LINK)).step).toMatchObject({ kind: 'over', last: true });
  });
});

describe('where the storm begins', () => {
  const twelves = (s: SkyfolkState) =>
    s.board.gardens.flatMap(({ number }, at) => (number === 12 ? [at] : []));

  it('is as drawn, and otherwise over a 12 that the host can choose', () => {
    expect(drawn.storm).toBe(hex(2, 0));
    const s = skyfolk.create(names(4), 'twelve', { map: 'kites' });
    const both = twelves(s);
    expect(both).toHaveLength(2);
    expect(both).toContain(s.storm);
    expect(s.step).toEqual({ kind: 'board', storms: both });
    const other = both.find((at) => at !== s.storm) ?? -1;
    const moved = skyfolk.apply(s, 'p1', { type: 'storm', to: other });
    if (!moved.ok) throw new Error(moved.error.message);
    expect(moved.state.storm).toBe(other);
    expect(moved.state.step).toEqual(s.step);
    const wrong = both.includes(hex(0, 0)) ? hex(0, 1) : hex(0, 0);
    expect(skyfolk.apply(s, 'p1', { type: 'storm', to: wrong }).ok).toBe(false);
    expect(skyfolk.apply(s, 'p2', { type: 'storm', to: other }).ok).toBe(false);
  });

  it('leaves the small islands as they are, whatever else is laid anew', () => {
    for (let i = 0; i < 20; i++) {
      const s = skyfolk.create(names(3), `small-${i}`, { map: 'kites' });
      CHART.places.forEach((place, at) => {
        if (/^[GD]$/.test(place))
          expect(s.board.gardens[at]).toEqual(drawn.board.gardens[at]);
      });
    }
  });
});
