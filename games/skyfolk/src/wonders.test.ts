import { describe, expect, it } from 'vitest';

import { firstCorners } from './island';
import { chartOf, cornerAt } from './maps';
import { skyfolk } from './rules';
import { pointsOf } from './state';
import { Game } from './testing';
import type { Goods, Home, SkyfolkState, Wonder } from './types';
import { claimable, isReadyFor, STEP_COST } from './wonders';

const names = (count: number) => Array.from({ length: count }, (_, i) => `p${i + 1}`);
const RICH: Goods = [4, 4, 4, 4, 4];
const MAP = 'wonders-4';
const LARGE = 'wonders-6';

function on(change: Partial<SkyfolkState> = {}, count: 4 | 6 = 4): Game {
  const game = new Game({ count });
  game.state = {
    ...skyfolk.create(names(count), 'wonders', { map: 'wonders', board: 'first' }),
    turn: 'p1',
    turns: 3,
    rolled: true,
    step: { kind: 'act' },
    happened: [],
    ...change,
  };
  return game;
}
const home = (windmill = false, by = 'p1'): Home => ({ by, windmill });
/** Homes far from each other, on the main island but at no stone. */
const homes = (windmills: number, cottages: number, by = 'p1') => {
  const own: Record<number, Home> = {};
  const { land } = chartOf(MAP);
  const free = firstCorners(on().state).filter(
    (at) => !on().state.board.harbours.some((h) => land.edges[h.edge]?.ends.includes(at)),
  );
  for (const at of free) {
    if (Object.keys(own).length === windmills + cottages) break;
    if (land.corners[at]?.next.some((next) => own[next] !== undefined)) continue;
    own[at] = home(Object.keys(own).length < windmills, by);
  }
  return own;
};
const stone = (wonder: Wonder, i = 0, map: typeof MAP | typeof LARGE = MAP) =>
  cornerAt(map, chartOf(map).plan.wonders?.stones[wonder]?.[i] ?? [0, 0, 0]);

describe('the start', () => {
  it('has five wonders for three or four, and seven for five or six', () => {
    for (const [count, all] of [
      [3, 5],
      [4, 5],
      [5, 7],
      [6, 7],
    ] as const) {
      const { wonders = {}, raider } = skyfolk.create(names(count), 'all', {
        map: 'wonders',
      });
      expect(Object.values(wonders)).toEqual(
        Array.from({ length: all }, () => ({ by: null, level: 0 })),
      );
      expect(raider).toBeNull();
    }
  });

  it('has other harbours each time, even with the gardens as drawn', () => {
    for (const count of [4, 6]) {
      const seen = Array.from({ length: 8 }, (_, i) =>
        skyfolk
          .create(names(count), `harbours-${i}`, { map: 'wonders', board: 'first' })
          .board.harbours.map(({ good }) => good)
          .join(),
      );
      expect(new Set(seen).size).toBeGreaterThan(1);
    }
  });

  it('lets nobody begin on a small island, at a stone or next to those of a strait', () => {
    for (const [map, count] of [
      [MAP, 4],
      [LARGE, 6],
    ] as const) {
      const { land, regions, plan } = chartOf(map);
      const s = skyfolk.create(names(count), 'begin', { map: 'wonders' });
      const free = firstCorners(s);
      const { stones = {}, closed = [] } = plan.wonders ?? {};
      const kept = [...Object.values(stones).flat(), ...closed].map((side) =>
        cornerAt(map, side),
      );
      expect(new Set(kept).size).toBe(count === 4 ? 11 : 17);
      for (const at of kept) expect(free).not.toContain(at);
      for (const at of free)
        expect(land.corners[at]?.hexes.some((hex) => regions?.[hex] === 'a')).toBe(true);
    }
  });

  it('puts every wonder in open sky of its own, away from the harbours', () => {
    for (const map of [MAP, LARGE] as const) {
      const { land, places, starts, plan } = chartOf(map);
      const sites = Object.values(plan.wonders?.sites ?? {}).map(
        ([row, place]) => (starts[row] ?? 0) + place,
      );
      expect(new Set(sites).size).toBe(sites.length);
      const { board } = skyfolk.create(names(4), 'sites', { map: 'wonders' });
      for (const hex of sites) {
        expect(places[hex]).toBe('~');
        if (map === MAP)
          for (const { edge } of board.harbours)
            expect(land.edges[edge]?.hexes).not.toContain(hex);
      }
    }
  });
});

describe('what a wonder needs', () => {
  const ready = (wonder: Wonder, change: Partial<SkyfolkState>, points = 0) =>
    isReadyFor(on(change).state, 'p1', wonder, points);

  it('is two windmills for the theatre and the library', () => {
    for (const wonder of ['theatre', 'library'] as const) {
      expect(ready(wonder, { homes: homes(1, 1) })).toBe(false);
      expect(ready(wonder, { homes: homes(2, 0) })).toBe(true);
    }
  });

  it('is a windmill and six points for the palace', () => {
    expect(ready('palace', { homes: homes(1, 1) }, 5)).toBe(false);
    expect(ready('palace', { homes: homes(1, 1) }, 6)).toBe(true);
    expect(ready('palace', { homes: homes(0, 1) }, 9)).toBe(false);
  });

  it('is a home of their own at one of its stones for the wall, the bridge and the lighthouse', () => {
    for (const [map, count, wonder, i] of [
      [MAP, 4, 'wall', 4],
      [MAP, 4, 'bridge', 1],
      [LARGE, 6, 'lighthouse', 0],
    ] as const) {
      const at = stone(wonder, i, map);
      const mine = on({ homes: { [at]: home() } }, count).state;
      expect(isReadyFor(mine, 'p1', wonder, 0)).toBe(true);
      expect(isReadyFor(mine, 'p2', wonder, 0)).toBe(false);
    }
  });

  it('is a windmill at a harbour and a route of five for the owl', () => {
    const { land } = chartOf(MAP);
    const { board } = on().state;
    const [a = 0] = land.edges[board.harbours[0]?.edge ?? 0]?.ends ?? [];
    const way: number[] = [];
    let corner = a;
    while (way.length < 5) {
      const edge = land.corners[corner]?.edges.find((e) => !way.includes(e)) ?? -1;
      way.push(edge);
      corner = land.edges[edge]?.ends.find((end) => end !== corner) ?? -1;
    }
    const bridges = (count: number) =>
      Object.fromEntries(way.slice(0, count).map((edge) => [edge, 'p1']));
    const there = { [a]: home(true) };
    expect(ready('owl', { homes: there, bridges: bridges(5) })).toBe(true);
    expect(ready('owl', { homes: there, bridges: bridges(4) })).toBe(false);
    expect(ready('owl', { homes: { [a]: home() }, bridges: bridges(5) })).toBe(false);
  });
});

describe('building a wonder', () => {
  it('begins with a choice that costs nothing, one for each player', () => {
    const game = on({ homes: { ...homes(2, 0), [stone('wall')]: home() } });
    expect(claimable(game.state, 'p1', 5)).toEqual(['theatre', 'wall']);
    expect(game.refusal('p1', { type: 'raise' })).toBe('no_wonder');
    game.do('p1', { type: 'claim', wonder: 'theatre' });
    expect(game.state.wonders?.theatre).toEqual({ by: 'p1', level: 0 });
    expect(game.refusal('p1', { type: 'claim', wonder: 'wall' })).toBe('one_wonder');
    expect(game.refusal('p1', { type: 'raise' })).toBe('too_poor');
  });

  it('is only for whoever has what it needs, and came first', () => {
    const game = on({
      homes: homes(2, 0),
      wonders: { theatre: { by: 'p2', level: 0 }, palace: { by: null, level: 0 } },
    });
    expect(game.refusal('p1', { type: 'claim', wonder: 'theatre' })).toBe('taken');
    expect(game.refusal('p1', { type: 'claim', wonder: 'palace' })).toBe('not_ready');
    // The library is not in the small box.
    expect(game.refusal('p1', { type: 'claim', wonder: 'library' })).toBe('taken');
  });

  it('takes the same five goods for each step, as many steps a turn as they can pay', () => {
    const { hands } = on().state;
    const game = on({
      homes: homes(2, 0),
      hands: { ...hands, p1: [2, 2, 6, 0, 1] },
    });
    game.do('p1', { type: 'claim', wonder: 'theatre' });
    game.do('p1', { type: 'raise' }).do('p1', { type: 'raise' });
    expect(game.hand('p1')).toEqual([0, 0, 0, 0, 1]);
    expect(game.state.wonders?.theatre?.level).toBe(2);
    expect(game.step.kind).toBe('act');
    for (const cost of Object.values(STEP_COST))
      expect(cost.reduce<number>((a, b) => a + b, 0)).toBe(5);
  });
});

describe('winning', () => {
  it('takes the fourth step, whatever the points', () => {
    const game = on({
      homes: homes(2, 0),
      hands: { ...on().state.hands, p1: RICH },
      wonders: { theatre: { by: 'p1', level: 3 }, wall: { by: null, level: 0 } },
    });
    game.do('p1', { type: 'raise' });
    expect(game.step).toEqual({ kind: 'over', winner: 'p1' });
    expect(pointsOf(game.state, 'p1')).toBe(4);
  });

  it('or 10 points and a higher step than anyone else', () => {
    const at = (own: number, other: number) =>
      on({
        homes: homes(5, 0),
        hands: { ...on().state.hands, p1: RICH },
        wonders: {
          theatre: { by: 'p1', level: own },
          wall: { by: 'p2', level: other },
        },
      });
    // Ten points alone, or as high as another: the game goes on.
    const none = on({ homes: homes(5, 0), hands: { ...on().state.hands, p1: RICH } });
    none.do('p1', { type: 'supply', trade: [-4, 1, 0, 0, 0] });
    expect(none.step.kind).toBe('act');
    const equal = at(1, 2).do('p1', { type: 'raise' });
    expect(equal.step.kind).toBe('act');
    const higher = at(1, 1).do('p1', { type: 'raise' });
    expect(higher.step).toEqual({ kind: 'over', winner: 'p1' });
  });

  it('comes only in their own turn', () => {
    const game = on({
      homes: homes(5, 0, 'p2'),
      hands: { ...on().state.hands, p1: RICH },
      wonders: { theatre: { by: 'p2', level: 1 } },
    });
    game.do('p1', { type: 'supply', trade: [-4, 1, 0, 0, 0] });
    expect(game.step.kind).toBe('act');
    game.do('p1', { type: 'end' });
    expect(game.step).toEqual({ kind: 'over', winner: 'p2' });
  });
});

it('brings a point for the first home on each small island', () => {
  const { land, regions } = chartOf(MAP);
  const edge = land.edges.findIndex(
    ({ ends, hexes }) =>
      hexes.every((hex) => regions?.[hex] == null) &&
      ends.some((c) => land.corners[c]?.hexes.some((hex) => regions?.[hex] === 'b')),
  );
  const at =
    land.edges[edge]?.ends.find((c) =>
      land.corners[c]?.hexes.some((hex) => regions?.[hex] === 'b'),
    ) ?? -1;
  const game = on({
    airships: { [edge]: 'p1' },
    hands: { ...on().state.hands, p1: RICH },
  });
  game.do('p1', { type: 'build', what: 'cottage', at });
  expect(pointsOf(game.state, 'p1')).toBe(2);
});
