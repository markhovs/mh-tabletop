import { describe, expect, it } from 'vitest';

import { COST } from './content';
import { only } from './goods';
import { firstCorners, longestRoute, movable, placesFor, placesToSail } from './island';
import { chartOf } from './maps';
import { skyfolk } from './rules';
import { pointsOf, supplyOf } from './state';
import { Game } from './testing';
import type { Garden, Goods, MapId } from './types';

type Given = NonNullable<ConstructorParameters<typeof Game>[0]>;

/** A game on a map, with nothing on it but what is given. */
function on(map: 'shores' | 'fog', given: Given = {}) {
  const { count = 4 } = given;
  const players = Array.from({ length: count }, (_, i) => `p${i + 1}`);
  const { board, storm, raider, hidden } = skyfolk.create(players, 'sky', {
    map,
    board: 'first',
  });
  if (raider === undefined || hidden === undefined) throw new Error('no open sky');
  return new Game({ board, storm, raider, hidden, ...given, count });
}

const mapOf = (map: MapId) => {
  const { land, plan, regions: drawn } = chartOf(map);
  const regions = drawn ?? [];
  const at = (place: string) => plan.rows.join(' ').split(' ').indexOf(place);
  const corners = (place: string) => land.hexes[at(place)]?.corners ?? [];
  const between = (a: number, b: number) =>
    land.edges.findIndex(({ ends }) => ends.includes(a) && ends.includes(b));
  /** The edges of the shortest way over open sky. */
  const way = (from: number, to: number, no: readonly number[] = []): number[] => {
    const sky = (edge: number) => {
      const { hexes } = land.edges[edge] ?? { hexes: [] };
      const places = plan.rows.join(' ').split(' ');
      return hexes.length === 1 || hexes.some((h) => (places[h] ?? '~') === '~');
    };
    const paths = [{ corner: from, edges: [] as number[] }];
    const seen = new Set([from, ...no]);
    for (const { corner, edges } of paths) {
      if (corner === to) return edges;
      for (const edge of land.corners[corner]?.edges ?? []) {
        const next = land.edges[edge]?.ends.find((end) => end !== corner) ?? 0;
        if (seen.has(next) || !sky(edge)) continue;
        seen.add(next);
        paths.push({ corner: next, edges: [...edges, edge] });
      }
    }
    throw new Error('no way');
  };
  return { land, regions, at, corners, between, way };
};
const SHORES = mapOf('shores-4');
const FOG = mapOf('fog-4');

const RICH: Goods = [5, 5, 5, 5, 5];

describe('the shores', () => {
  it('counts two gardens with sky between them as one island where the book does', () => {
    const { regions, at } = mapOf('shores-6');
    expect(regions[at('M6')]).toBe(regions[at('H12')]);
    expect(regions[at('W3')]).toBe(regions[at('G10')]);
    expect(new Set(regions.filter((region) => region !== null)).size).toBe(5);
  });

  it('plays without open sky unless someone wants it', () => {
    const { board, airships, raider } = skyfolk.create(['a', 'b', 'c'], 'plain', {});
    expect([board.map, airships, raider]).toEqual([undefined, undefined, undefined]);
  });
});

describe('the first cottages', () => {
  it('stand on the main island', () => {
    const game = on('shores');
    const { regions, land } = SHORES;
    for (const corner of firstCorners(game.state))
      expect(land.corners[corner]?.hexes.map((hex) => regions[hex])).toContain('a');
    expect(firstCorners(game.state).length).toBeGreaterThan(30);
  });

  it('can have an airship instead of a bridge on the coast, but not beside the raider', () => {
    const { corners, land, at } = SHORES;
    const [corner = 0] = corners('W12').filter(
      (c) =>
        land.corners[c]?.hexes.length === 3 && land.corners[c]?.hexes.includes(at('P5')),
    );
    const game = on('shores', { step: { kind: 'bridge', placed: 7, from: corner } });
    const choices = skyfolk
      .legalIntents(game.state, 'p1')
      .flatMap((i) => (i.type === 'place' && i.airship ? [i.at] : []));
    expect(choices.length).toBeGreaterThan(0);
    const [edge = 0] = choices;
    const beside = land.edges[edge]?.hexes.find(
      (hex) => game.state.board.gardens[hex]?.kind === 'sky',
    );
    const raided = on('shores', {
      raider: beside ?? null,
      step: { kind: 'bridge', placed: 7, from: corner },
    });
    expect(raided.refusal('p1', { type: 'place', at: edge, airship: true })).toBe(
      'not_beside',
    );
    game.do('p1', { type: 'place', at: edge, airship: true });
    expect(game.state.airships).toEqual({ [edge]: 'p1' });
    expect(game.state.bridges).toEqual({});
  });
});

/** A line from a home on the main island to the small island above it. */
const HOME = SHORES.corners('F6')[0] ?? 0;
const FAR = SHORES.corners('M8')[3] ?? 0;
const LINE = SHORES.way(HOME, FAR);

describe('airships', () => {
  it('cost 1 bloomwood and 1 silk and begin at a home, not at a bridge', () => {
    expect(COST.airship).toEqual([1, 0, 1, 0, 0]);
    const [first = 0] = LINE;
    const game = on('shores', { cottages: { p1: [HOME] }, hands: { p1: RICH } });
    game.do('p1', { type: 'build', what: 'airship', at: first });
    expect(game.hand('p1')).toEqual([4, 5, 4, 5, 5]);
    // A bridge can't lie where an airship flies, nor go on from it.
    expect(placesFor(game.state, 'p1', 'bridge')).not.toContain(first);
    const [, second = 0] = LINE;
    expect(placesFor(game.state, 'p1', 'airship')).toContain(second);
    const { land } = SHORES;
    const inland = land.corners[HOME]?.edges.find((edge) => {
      const { hexes = [] } = land.edges[edge] ?? {};
      return hexes.every((hex) => game.state.board.gardens[hex]?.kind === undefined);
    });
    expect(placesFor(game.state, 'p1', 'airship')).not.toContain(inland);
  });

  it('are not built beside the raider', () => {
    const [first = 0] = LINE;
    const hex = SHORES.land.edges[first]?.hexes.find(
      (h) => chartOf('shores-4').places[h] === '~',
    );
    const game = on('shores', {
      cottages: { p1: [HOME] },
      hands: { p1: RICH },
      raider: hex ?? null,
    });
    expect(game.refusal('p1', { type: 'build', what: 'airship', at: first })).toBe(
      'no_place',
    );
  });

  it('count for the longest route, but join bridges only at a home of yours', () => {
    const { land } = SHORES;
    const inland = (corner: number, not: number[]) =>
      land.corners[corner]?.edges.find((e) => !not.includes(e) && !LINE.includes(e)) ?? 0;
    const bridge = inland(HOME, []);
    const airships = Object.fromEntries(LINE.map((edge) => [edge, 'p1']));
    const joined = on('shores', {
      cottages: { p1: [HOME] },
      bridges: { p1: [bridge] },
      airships,
    });
    expect(longestRoute(joined.state, 'p1')).toHaveLength(LINE.length + 1);
    const apart = on('shores', { bridges: { p1: [bridge] }, airships });
    expect(longestRoute(apart.state, 'p1')).toHaveLength(LINE.length);
  });

  it('move once a turn, from an open end, and not when built this turn', () => {
    const airships = Object.fromEntries(LINE.map((edge) => [edge, 'p1']));
    const game = on('shores', {
      cottages: { p1: [HOME] },
      airships,
      hands: { p1: RICH },
    });
    const last = LINE.at(-1) ?? 0;
    expect(movable(game.state, 'p1', [])).toEqual([last]);
    expect(movable(game.state, 'p1', [last])).toEqual([]);
    const [to = 0] = placesToSail(game.state, 'p1', last);
    game.do('p1', { type: 'sail', from: last, to });
    expect(game.state.airships?.[last]).toBeUndefined();
    expect(game.state.airships?.[to]).toBe('p1');
    expect(game.refusal('p1', { type: 'sail', from: to, to: last })).toBe('moved');
    game.do('p1', { type: 'end' });
    expect(game.state.fleet).toEqual({ built: [], moved: false });
  });

  it('stay while they join two homes, even when a rival settles between them', () => {
    const airships = Object.fromEntries(LINE.map((edge) => [edge, 'p1']));
    const { land } = SHORES;
    const between = LINE.slice(1).map(
      (edge, i) =>
        land.edges[edge]?.ends.find((c) => land.edges[LINE[i] ?? 0]?.ends.includes(c)) ??
        0,
    );
    const rival = between.find(
      (c) => !land.corners[c]?.next.some((n) => [HOME, FAR].includes(n)),
    );
    const cottages = { p1: [HOME, FAR], ...(rival === undefined ? {} : { p2: [rival] }) };
    expect(movable(on('shores', { cottages, airships }).state, 'p1', [])).toEqual([]);
  });

  it('may not leave the raider', () => {
    const airships = Object.fromEntries(LINE.map((edge) => [edge, 'p1']));
    const last = LINE.at(-1) ?? 0;
    const hex = SHORES.land.edges[last]?.hexes.find(
      (h) => chartOf('shores-4').places[h] === '~',
    );
    const game = on('shores', {
      cottages: { p1: [HOME] },
      airships,
      raider: hex ?? null,
    });
    expect(movable(game.state, 'p1', [])).toEqual([]);
  });

  it('may leave a circle beside the home it starts and ends at', () => {
    const { land } = SHORES;
    const sky = land.corners[HOME]?.hexes.find(
      (h) => chartOf('shores-4').places[h] === '~',
    );
    const ring = land.hexes[sky ?? 0]?.edges ?? [];
    const airships = Object.fromEntries(ring.map((edge) => [edge, 'p1']));
    const beside = ring.filter((edge) => land.edges[edge]?.ends.includes(HOME));
    const tied = on('shores', { cottages: { p1: [HOME] }, airships });
    expect(movable(tied.state, 'p1', []).toSorted()).toEqual(beside.toSorted());
    expect(movable(on('shores', { airships }).state, 'p1', [])).toHaveLength(6);
  });

  it('may leave a circle that only hangs on a line between two homes', () => {
    const { land } = SHORES;
    const { places } = chartOf('shores-4');
    // Two pieces of open sky with one edge between them, which joins their circles by a stem.
    const isSky = (edge: number) =>
      (land.edges[edge]?.hexes ?? []).every((hex) => places[hex] === '~');
    const across = (edge: number, corner: number) =>
      land.edges[edge]?.ends.find((end) => end !== corner) ?? 0;
    const cases = land.hexes.flatMap(({ edges, corners }, hex) =>
      places[hex] !== '~'
        ? []
        : corners.flatMap((corner) => {
            const stem = land.corners[corner]?.edges.find((e) => !edges.includes(e));
            if (stem === undefined || !isSky(stem)) return [];
            const middle = across(stem, corner);
            const line = (land.corners[middle]?.edges ?? []).filter((e) => e !== stem);
            const homes = line.map((e) => across(e, middle));
            return line.length === 2 && !homes.some((home) => corners.includes(home))
              ? [{ ring: edges, stem, line, homes }]
              : [];
          }),
    );
    const [first] = cases;
    if (first === undefined) throw new Error('no such place');
    const { ring, stem, line, homes } = first;
    const game = on('shores', {
      cottages: { p1: homes },
      airships: Object.fromEntries([...ring, stem, ...line].map((edge) => [edge, 'p1'])),
      raider: null,
    });
    const free = ring.filter((edge) =>
      (land.edges[edge]?.hexes ?? []).some((hex) => places[hex] === '~'),
    );
    expect(movable(game.state, 'p1', []).toSorted((a, b) => a - b)).toEqual(
      free.toSorted((a, b) => a - b),
    );
  });

  it('can be what the bridge builders build', () => {
    const [first = 0, second = 0] = LINE;
    const game = on('shores', { cottages: { p1: [HOME] }, cards: { p1: ['builders'] } });
    game.do('p1', { type: 'play', card: 'builders' });
    game.do('p1', { type: 'build', what: 'airship', at: first });
    game.do('p1', { type: 'build', what: 'airship', at: second });
    expect(game.step.kind).toBe('act');
    expect(movable(game.state, 'p1', game.state.fleet?.built ?? [])).toEqual([]);
  });
});

describe('a new shore', () => {
  it('brings 2 points with the first home of each player there', () => {
    const airships = Object.fromEntries(LINE.map((edge) => [edge, 'p1']));
    const game = on('shores', {
      cottages: { p1: [HOME] },
      airships,
      hands: { p1: RICH },
      known: { p1: ['a'] },
    });
    game.do('p1', { type: 'build', what: 'cottage', at: FAR });
    expect(pointsOf(game.state, 'p1')).toBe(4);
    expect(game.view('p2').prizes).toEqual({ [FAR]: 2 });
    expect(game.state.known?.p1).toEqual(['a', 'b']);
    // Its points stay when it becomes a windmill.
    game.do('p1', { type: 'build', what: 'windmill', at: FAR });
    expect(pointsOf(game.state, 'p1')).toBe(5);
  });

  it('is won with 14 points, and the cloud islands with 12', () => {
    expect(on('shores').view(null).goal).toBe(14);
    expect(on('fog').view(null).goal).toBe(12);
    expect(new Game().view(null).goal).toBe(10);
  });
});

describe('the raider', () => {
  const [first = 0] = LINE;
  const hex =
    SHORES.land.edges[first]?.hexes.find((h) => chartOf('shores-4').places[h] === '~') ??
    0;
  const seven: Given = { step: { kind: 'storm' }, hands: { p2: [1, 0, 0, 0, 0] } };

  it('goes instead of the storm and takes a good from an airship there', () => {
    const game = on('shores', { ...seven, airships: { [first]: 'p2' } });
    const { storm } = game.state;
    game.do('p1', { type: 'raid', to: hex });
    expect(game.state).toMatchObject({ storm, raider: hex, step: { kind: 'act' } });
    expect([game.hand('p1'), game.hand('p2')]).toEqual([only(0), [0, 0, 0, 0, 0]]);
  });

  it('takes nothing from a home on the coast, nor when it flies away', () => {
    const game = on('shores', { ...seven, cottages: { p2: [HOME] } });
    game.do('p1', { type: 'raid', to: hex });
    expect(game.hand('p2')).toEqual(only(0));
    const away = on('shores', { ...seven, airships: { [first]: 'p2' } });
    away.do('p1', { type: 'raid', to: null });
    expect(away.state.raider).toBeNull();
    expect(away.hand('p2')).toEqual(only(0));
  });

  it('stays over open sky, and the storm over gardens', () => {
    const game = on('shores', seven);
    const { state } = game;
    expect(game.refusal('p1', { type: 'raid', to: SHORES.at('F6') })).toBe('nowhere');
    expect(game.refusal('p1', { type: 'raid', to: state.raider ?? null })).toBe(
      'same_place',
    );
    expect(game.refusal('p1', { type: 'storm', to: hex })).toBe('nowhere');
    const plain = new Game({ step: { kind: 'storm' } });
    expect(plain.refusal('p1', { type: 'raid', to: null })).toBe('nowhere');
  });
});

describe('a golden garden', () => {
  const corners = SHORES.corners('G4');
  const [one = 0, , two = 0, , three = 0] = corners;
  const rolled = (hands: Record<string, Goods> = {}) =>
    on('shores', {
      cottages: { p1: [one], p2: [two] },
      windmills: { p3: [three] },
      hands,
      rolled: false,
      step: { kind: 'roll' },
    }).roll('p1', 4);

  it('asks everyone there at the same time, and tells nobody what another chose', () => {
    const game = rolled();
    expect(game.step).toMatchObject({ kind: 'golden', owes: { p1: 1, p2: 1, p3: 2 } });
    expect(skyfolk.activePlayers(game.state)).toEqual(['p1', 'p2', 'p3']);
    game.do('p2', { type: 'pick', goods: only(4) });
    expect(game.refusal('p2', { type: 'pick', goods: only(4) })).toBe('not_now');
    expect(game.view('p2').pick).toEqual(only(4));
    const seen = JSON.stringify([game.view('p1'), game.view(null)]);
    expect(seen).not.toContain('"picks"');
    expect(game.view('p1').pick).toBeNull();
    expect(game.hand('p2')).toEqual([0, 0, 0, 0, 0]);
    game.do('p1', { type: 'pick', goods: only(0) });
    game.do('p3', { type: 'pick', goods: [1, 0, 0, 1, 0] });
    expect([game.hand('p1'), game.hand('p2'), game.hand('p3')]).toEqual([
      only(0),
      only(4),
      [1, 0, 0, 1, 0],
    ]);
    expect(game.step.kind).toBe('act');
  });

  it('takes exactly what each is owed, and only what the supply has', () => {
    const game = rolled({ p4: [19, 0, 0, 0, 0] });
    expect(game.refusal('p3', { type: 'pick', goods: only(1) })).toBe('wrong_number');
    expect(game.refusal('p1', { type: 'pick', goods: only(0) })).toBe('no_supply');
    expect(game.refusal('p4', { type: 'pick', goods: only(1) })).toBe('not_now');
  });

  it('gives nobody a good that too many chose, but the rest as it was chosen', () => {
    const game = rolled({ p4: [18, 0, 0, 0, 0] });
    game.do('p1', { type: 'pick', goods: only(0) });
    game.do('p2', { type: 'pick', goods: only(0) });
    game.do('p3', { type: 'pick', goods: only(1, 2) });
    expect([game.hand('p1'), game.hand('p2'), game.hand('p3')]).toEqual([
      only(0, 0),
      only(0, 0),
      only(1, 2),
    ]);
    expect(supplyOf(game.state)[0]).toBe(1);
    expect(game.state.happened.at(-1)).toMatchObject({ type: 'harvest', short: [0] });
  });

  it('counts with what other gardens bring with the same number', () => {
    // The meadow with a 4 brings p4 silk, and p1 wants the last one too.
    const game = on('shores', {
      cottages: { p1: [one], p4: [SHORES.corners('P4')[3] ?? 0] },
      hands: { p2: [0, 0, 18, 0, 0] },
      rolled: false,
      step: { kind: 'roll' },
    }).roll('p1', 4);
    game.do('p1', { type: 'pick', goods: only(2) });
    expect([game.hand('p1')[2], game.hand('p4')[2]]).toEqual([0, 0]);
  });

  it('gives nothing under the storm', () => {
    const game = on('shores', {
      cottages: { p1: [one] },
      storm: SHORES.at('G4'),
      rolled: false,
      step: { kind: 'roll' },
    }).roll('p1', 4);
    expect(game.step.kind).toBe('act');
  });

  it('is chosen for someone who is away', () => {
    const game = rolled({ p1: [3, 0, 3, 3, 3] });
    expect(skyfolk.autoMove?.(game.state, 'p1')).toEqual({
      type: 'pick',
      goods: only(1),
    });
  });
});

describe('the clouds', () => {
  const { land } = FOG;
  const clouds = new Set(
    chartOf('fog-4').places.flatMap((place, hex) => (place === '?' ? [hex] : [])),
  );
  const looksIn = (corner: number) =>
    land.corners[corner]?.hexes.some((h) => clouds.has(h));
  /** An edge that leads from outside to the clouds, and the home it starts at. */
  const edge = land.edges.findIndex(
    ({ ends: [a, b], hexes }) =>
      looksIn(a) !== looksIn(b) &&
      hexes.length === 2 &&
      hexes.every((h) => chartOf('fog-4').places[h] === '~'),
  );
  const home = land.edges[edge]?.ends.find((corner) => !looksIn(corner)) ?? 0;
  const under = (garden: Garden, given: Given = {}) =>
    on('fog', {
      cottages: { p1: [home] },
      hands: { p1: RICH },
      hidden: { places: [garden], numbers: [9] },
      ...given,
    });
  const sent = (garden: Garden, given: Given = {}) =>
    under(garden, given).do('p1', { type: 'build', what: 'airship', at: edge });
  const found = (game: Game) => game.state.happened.find((h) => h.type === 'found');

  it('open at once, get a number, and give one good of what grows there', () => {
    const game = sent({ good: 3, number: null });
    expect(found(game)).toMatchObject({ by: 'p1', garden: { good: 3, number: 9 } });
    expect(game.hand('p1')).toEqual([4, 5, 4, 6, 5]);
    expect(game.state.hidden).toEqual({ places: [], numbers: [] });
  });

  it('may hide open sky or a Hollow Isle, without a number or a good', () => {
    for (const garden of [
      { good: null, number: null, kind: 'sky' as const },
      { good: null, number: null },
    ]) {
      const game = sent(garden);
      expect(found(game)).toMatchObject({ garden });
      expect(game.hand('p1')).toEqual([4, 5, 4, 5, 5]);
      expect(game.state.hidden?.numbers).toEqual([9]);
    }
  });

  it('give a good of your choice from a golden garden, and then your turn goes on', () => {
    const game = sent({ good: null, number: null, kind: 'golden' });
    expect(game.step).toMatchObject({ kind: 'golden', owes: { p1: 1 }, number: null });
    game.do('p1', { type: 'pick', goods: only(4) });
    expect(game.hand('p1')).toEqual([4, 5, 4, 5, 6]);
    expect(game.step.kind).toBe('act');
  });

  it('give a good from each garden that a first bridge opens, golden ones too', () => {
    // Land that was found has clouds around it still when someone begins there.
    const at = FOG.land.edges.findIndex(({ ends, hexes }) =>
      ends.every((corner) =>
        FOG.land.corners[corner]?.hexes.some((hex) => !hexes.includes(hex)),
      ),
    );
    const { ends, hexes } = FOG.land.edges[at] ?? { ends: [0, 0], hexes: [] };
    const beyond = ends.flatMap((corner) =>
      (FOG.land.corners[corner]?.hexes ?? []).filter((hex) => !hexes.includes(hex)),
    );
    const { board } = on('fog').state;
    const gardens = board.gardens.map((garden, hex): Garden => {
      if (beyond.includes(hex)) return { good: null, number: null, kind: 'clouds' };
      return hexes.includes(hex) ? { good: 0, number: 4 } : garden;
    });
    const golden: Garden = { good: null, number: null, kind: 'golden' };
    const game = on('fog', {
      board: { ...board, gardens },
      hidden: { places: [golden, golden], numbers: [9, 5] },
      cottages: { p1: [ends[0]] },
      turns: 0,
      step: { kind: 'bridge', placed: 0, from: ends[0] },
    });
    game.do('p1', { type: 'place', at });
    expect(game.step).toMatchObject({ kind: 'golden', owes: { p1: 2 } });
    game.do('p1', { type: 'pick', goods: only(1, 2) });
    expect(game.hand('p1')).toEqual(only(1, 2));
  });

  it('open between the two of the bridge builders', () => {
    const game = under(
      { good: null, number: null, kind: 'golden' },
      {
        step: { kind: 'bridges', left: 2 },
      },
    );
    game.do('p1', { type: 'build', what: 'airship', at: edge });
    game.do('p1', { type: 'pick', goods: only(0) });
    expect(game.step).toEqual({ kind: 'bridges', left: 1 });
  });

  it('open to an airship that moves there', () => {
    const other = land.corners[home]?.edges.find((e) => e !== edge) ?? 0;
    const game = under({ good: 1, number: null }, { airships: { [other]: 'p1' } });
    game.do('p1', { type: 'sail', from: other, to: edge });
    expect(found(game)).toBeDefined();
    expect(game.hand('p1')).toEqual([5, 6, 5, 5, 5]);
  });

  it('open to a first airship, and give even then', () => {
    const game = under(
      { good: null, number: null, kind: 'golden' },
      { step: { kind: 'bridge', placed: 0, from: home }, hands: {} },
    );
    game.do('p1', { type: 'place', at: edge, airship: true });
    expect(game.step.kind).toBe('golden');
    expect(skyfolk.activePlayers(game.state)).toEqual(['p1']);
    game.do('p1', { type: 'pick', goods: only(2) });
    expect(game.hand('p1')).toEqual(only(2));
    expect(game.step).toEqual({ kind: 'cottage', placed: 1 });
    expect(game.state.turn).toBe('p2');
  });

  it('keep what they hide from everyone', () => {
    const game = on('fog');
    const seen = JSON.stringify([game.view('p1'), game.view(null)]);
    expect(seen).not.toContain('hidden');
    expect(game.view('p1').board.gardens.filter((g) => g.kind === 'clouds')).toHaveLength(
      12,
    );
  });
});
