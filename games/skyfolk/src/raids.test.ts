import { describe, expect, it } from 'vitest';

import { none } from './goods';
import { firstCorners, freeEdgesAt, piecesLeft, placesFor } from './island';
import { autoMove } from './legal';
import {
  allStormshipsOf,
  canAttack,
  isOpen,
  lineOf,
  nextOnLine,
  stillToFly,
  stormshipsOf,
} from './lines';
import { chartOf, cornerAt, edgeAt, placeOf } from './maps';
import { stepKey } from './pace';
import { prowl, takeCrews } from './raids';
import { skyfolk } from './rules';
import { draft, pointsOf } from './state';
import { Game } from './testing';
import type { Goods, MapId, SkyfolkState } from './types';
import { questionOf } from './ui/staging';

const names = (count: number) => Array.from({ length: count }, (_, i) => `p${i + 1}`);
const RICH: Goods = [3, 3, 3, 3, 3];
const FOUR = 'roost-4';
const crews = (map: MapId) => chartOf(map).plan.raids?.crews ?? [];
const route = (map: MapId) =>
  (chartOf(map).plan.raids?.route ?? []).map((place) => placeOf(map, place));

/** The map with the first place for p1, the second for p2 and so on, and p1 to act. */
function on(change: Partial<SkyfolkState> = {}, count: 3 | 4 | 6 = 4): Game {
  const game = new Game({ count });
  const s = draft(skyfolk.create(names(count), 'roost', { map: 'roost' }));
  s.homes = {};
  s.airships = {};
  takeCrews(s, names(count));
  game.state = {
    ...s,
    turn: 'p1',
    turns: 3,
    rolled: true,
    step: { kind: 'act' },
    happened: [],
    ...change,
  };
  return game;
}

/** Builds someone's line on, always the first way that is free. */
function extend(game: Game, p: string, steps = 99): Game {
  for (let i = 0; i < steps; i++) {
    const [edge] = nextOnLine(game.state, p);
    if (edge === undefined) break;
    game.state = {
      ...game.state,
      airships: { ...game.state.airships, [edge]: p },
    };
  }
  return game;
}
const line = (game: Game, p = 'p1') => lineOf(game.state, p)?.edges ?? [];
/** A line to the roost with so many stormships. */
const ready = (count: number, change: Partial<SkyfolkState> = {}) => {
  const game = extend(on(change), 'p1');
  game.state = { ...game.state, stormships: line(game).slice(0, count) };
  return game;
};
/** Attacks with dice that show this. */
function attack(game: Game, strength: number): Game {
  for (let i = 0; i < 500; i++) {
    const before = game.state;
    game.state = { ...before, seed: `attack-${i}` };
    game.do('p1', { type: 'attack' });
    const told = game.state.happened.findLast((h) => h.type === 'attacked');
    if (told?.strength === strength) return game;
    game.state = before;
  }
  throw new Error(`the die never shows ${strength}`);
}
/** Rolls exactly these dice. */
function dice(game: Game, low: number, high: number): Game {
  for (let i = 0; i < 5_000; i++) {
    const before = game.state;
    game.state = { ...before, seed: `both-${i}` };
    game.do(game.state.turn, { type: 'roll' });
    const [a = 0, b = 0] =
      game.state.happened.findLast((h) => h.type === 'rolled')?.dice ?? [];
    if (Math.min(a, b) === low && Math.max(a, b) === high) return game;
    game.state = before;
  }
  throw new Error('the dice never show that');
}

describe('the start', () => {
  it.each([3, 4, 5, 6])('gives each of %i players a place on the map', (count) => {
    const s = skyfolk.create(names(count), 'start', { map: 'roost' });
    expect(Object.keys(s.homes)).toHaveLength(count);
    expect(Object.keys(s.airships ?? {})).toHaveLength(count);
    for (const p of names(count)) {
      expect(s.roosts?.[p]?.lairs).toBe(3);
      // Their airship touches their home, and flies.
      const [edge = -1] = freeOf(s, p);
      expect(isOpen(s, edge)).toBe(true);
      const { ends = [] } = chartOf(s.board.map ?? FOUR).land.edges[edge] ?? {};
      expect(ends.some((corner) => s.homes[corner]?.by === p)).toBe(true);
      // The home that the raiders hold is one of their five.
      expect(piecesLeft(s, p, 'cottage')).toBe(3);
    }
    expect(s.storm).toBe(-1);
    expect(s.raider).toBeNull();
    expect(s.prowler).toBe(route(s.board.map ?? FOUR)[0]);
  });

  it('has more cards against the raiders in place of the landmarks', () => {
    const callers = (count: number) => {
      const { deck } = skyfolk.create(names(count), 'deck', { map: 'roost' });
      return [deck.length, deck.filter((kind) => kind === 'stormcaller').length];
    };
    expect(callers(3)).toEqual([20, 14]);
    expect(callers(4)).toEqual([25, 19]);
    expect(callers(6)).toEqual([34, 25]);
  });

  it('places two more homes each, on the main island alone', () => {
    let s = skyfolk.create(names(3), 'place', { map: 'roost' });
    const act = (p: string, intent: Parameters<typeof skyfolk.apply>[2]) => {
      const next = skyfolk.apply(s, p, intent);
      if (!next.ok) throw new Error(next.error.message);
      s = next.state;
    };
    act('p1', { type: 'begin' });
    while (s.step.kind === 'first')
      for (const p of skyfolk.activePlayers(s)) act(p, { type: 'roll' });
    expect(s.step).toEqual({ kind: 'cottage', placed: 0 });
    const { regions, land } = chartOf(FOUR);
    for (const corner of firstCorners(s))
      expect(land.corners[corner]?.hexes.some((hex) => regions?.[hex] === 'a')).toBe(
        true,
      );
    while (s.step.kind !== 'roll') act(s.turn, autoMove(s, s.turn));
    for (const p of names(3))
      expect(Object.values(s.homes).filter(({ by }) => by === p)).toHaveLength(3);
  });

  function freeOf(s: SkyfolkState, p: string) {
    return Object.entries(s.airships ?? {}).flatMap(([edge, by]) =>
      by === p ? [Number(edge)] : [],
    );
  }
});

describe('a line to the west', () => {
  it.each([
    [FOUR, 3],
    [FOUR, 4],
    ['roost-6', 6],
  ] as const)(
    'gets everyone on %s to their roost past their landing place',
    (map, count) => {
      const game = on({}, count);
      const lengths = names(count).map((p) => {
        extend(game, p);
        const own = lineOf(game.state, p);
        expect(own).toMatchObject({ landed: true, end: game.state.roosts?.[p]?.at });
        expect(canAttack(game.state, p)).toBe(true);
        expect(new Set(own?.edges).size).toBe(own?.edges.length);
        for (const edge of own?.edges ?? []) expect(isOpen(game.state, edge)).toBe(true);
        return own?.edges.length ?? 0;
      });
      // Everyone has an airship for every edge of it, whoever comes last.
      expect(Math.max(...lengths)).toBeLessThanOrEqual(15);
      expect(crews(map).length).toBeGreaterThanOrEqual(count);
      expect(Object.keys(game.state.airships ?? {})).toHaveLength(
        lengths.reduce((a, b) => a + b, 0),
      );
    },
  );

  it('stays as short whoever builds first', () => {
    for (const [count, map] of [
      [4, FOUR],
      [6, 'roost-6'],
    ] as const) {
      const alone = names(count).map((p) => line(extend(on({}, count), p), p).length);
      for (const order of [names(count), names(count).toReversed()]) {
        const game = on({}, count);
        // Step by step in turn, and all of one line after the other.
        for (let i = 0; i < 15; i++) for (const p of order) extend(game, p, 1);
        expect([map, ...names(count).map((p) => line(game, p).length)]).toEqual([
          map,
          ...alone,
        ]);
        const whole = on({}, count);
        for (const p of order) extend(whole, p);
        expect(names(count).map((p) => line(whole, p).length)).toEqual(alone);
      }
    }
  });

  it('can still begin from another home when the first is closed in', () => {
    const { state } = on({ airships: {}, homes: {} });
    const { land } = chartOf(FOUR);
    const from = (...corners: number[]): SkyfolkState => ({
      ...state,
      homes: Object.fromEntries(corners.map((at) => [at, { by: 'p1', windmill: false }])),
    });
    const [first = -1, ...rest] = firstCorners(state).filter((at) =>
      Number.isFinite(stillToFly(from(at), 'p1')),
    );
    const other = rest.at(-1) ?? -1;
    const around = land.corners[first]?.edges ?? [];
    const airships = Object.fromEntries(around.map((edge) => [edge, 'p2']));
    expect(stillToFly({ ...from(first), airships }, 'p1')).toBe(Number.POSITIVE_INFINITY);
    expect(stillToFly({ ...from(first, other), airships }, 'p1')).toBe(
      stillToFly(from(other), 'p1'),
    );
  });

  it('keeps its stormships when a home is built in the middle of it', () => {
    // A line that follows the coast for a while, with homes only where it begins.
    let tried = 0;
    const { map = FOUR } = on().state.board;
    chartOf(map).land.corners.forEach((_, at) => {
      const start = on({ airships: {}, homes: { [at]: { by: 'p1', windmill: false } } });
      if (!firstCorners(on({ homes: {} }).state).includes(at)) return;
      const game = extend(start, 'p1');
      if (!canAttack(game.state, 'p1')) return;
      game.state = { ...game.state, stormships: line(game).slice(0, 5) };
      for (const corner of placesFor(game.state, 'p1', 'cottage')) {
        const homes = { ...game.state.homes, [corner]: { by: 'p1', windmill: false } };
        expect(stormshipsOf({ ...game.state, homes }, 'p1')).toHaveLength(5);
        tried++;
      }
    });
    expect(tried).toBeGreaterThan(0);
  });

  it('never branches or goes past the roost', () => {
    const game = extend(on({ hands: hands(RICH) }), 'p1', 3);
    const { map = FOUR } = game.state.board;
    const { land, regions } = chartOf(map);
    const ashore = (edge: number) =>
      land.edges[edge]?.hexes.some((hex) => regions?.[hex] === 'a') === true;
    const away = placesFor(game.state, 'p1', 'airship').filter((e) => !ashore(e));
    expect(away.length).toBeGreaterThan(0);
    for (const edge of away) expect(land.edges[edge]?.ends).toContain(ends(game));
    extend(game, 'p1');
    expect(placesFor(game.state, 'p1', 'airship').filter((e) => !ashore(e))).toEqual([]);
    // Along the main island others may go.
    expect(placesFor(game.state, 'p1', 'airship').some(ashore)).toBe(true);
  });

  const ends = (game: Game) => lineOf(game.state, 'p1')?.end ?? -1;

  it('lets a home stand at their own landing place, and nowhere else in the west', () => {
    const game = extend(on({ hands: hands(RICH) }), 'p1');
    const landing = game.state.roosts?.p1?.landing ?? -1;
    const { land, regions } = chartOf(FOUR);
    const west = placesFor(game.state, 'p1', 'cottage').filter(
      (at) => !land.corners[at]?.hexes.some((hex) => regions?.[hex] === 'a'),
    );
    expect(west).toEqual([landing]);
    game.do('p1', { type: 'build', what: 'cottage', at: landing });
    // From there no bridge and no other line begins.
    expect(freeEdgesAt(game.state, landing, 'p1')).toEqual([]);
    expect(freeEdgesAt(game.state, landing, 'p1', 'airship')).toEqual([]);
    expect(canAttack(game.state, 'p1')).toBe(true);
  });
});

const hands = (goods: Goods) => Object.fromEntries(names(4).map((p) => [p, goods]));

describe('stormships', () => {
  const caller = (game: Game) => {
    game.state = {
      ...game.state,
      cards: { ...game.state.cards, p1: [{ kind: 'stormcaller', turn: 0 }] },
      carded: false,
    };
    return game.do('p1', { type: 'play', card: 'stormcaller' });
  };

  it('are made from where the line begins, with no storm and nobody robbed', () => {
    const game = extend(on(), 'p1');
    const edges = line(game);
    caller(game);
    expect(game.state.stormships).toEqual([edges[0]]);
    expect(game.step).toEqual({ kind: 'act' });
    caller(game);
    expect(game.state.stormships).toEqual(edges.slice(0, 2));
    // They count for no circle.
    expect(game.state.callers.p1).toBe(0);
    expect(game.state.circle).toBeNull();
  });

  it('take an airship of the line that isn’t one yet', () => {
    const game = on();
    game.state = {
      ...game.state,
      stormships: line(game),
      cards: { ...game.state.cards, p1: [{ kind: 'stormcaller', turn: 0 }] },
    };
    expect(game.refusal('p1', { type: 'play', card: 'stormcaller' })).toBe(
      'not_playable',
    );
  });

  it('stay stormships when they move', () => {
    const game = on();
    const [from = -1] = line(game);
    game.state = { ...game.state, stormships: [from] };
    const to = skyfolk
      .legalIntents(game.state, 'p1')
      .find((intent) => intent.type === 'sail' && intent.from === from);
    if (to?.type !== 'sail') throw new Error('it cannot move');
    game.do('p1', to);
    expect(allStormshipsOf(game.state, 'p1')).toEqual([to.to]);
  });
});

describe('the fleet', () => {
  const beside = (p: 1 | 2 | 3 | 4) => {
    const at = cornerAt(FOUR, crews(FOUR)[p - 1]?.home ?? [0, 0, 0]);
    return chartOf(FOUR).land.corners[at]?.hexes ?? [];
  };
  /** One place before a stop beside p1’s home, so that the lowest roll gets there. */
  const before = (steps: number) => {
    const way = route(FOUR);
    const stop = way.findIndex((hex) => beside(1).includes(hex));
    return way[(stop - steps + way.length) % way.length] ?? 0;
  };
  const roll = { rolled: false, step: { kind: 'roll' } } as const;

  it('goes round and round beside the main island', () => {
    for (const map of [FOUR, 'roost-6'] as const) {
      const { land, places } = chartOf(map);
      const way = route(map);
      expect(new Set(way).size).toBe(14);
      way.forEach((hex, i) => {
        expect(places[hex]).toBe('~');
        const next = way[(i + 1) % way.length] ?? -1;
        expect(
          land.hexes[hex]?.edges.some((e) => land.edges[e]?.hexes.includes(next)),
        ).toBe(true);
      });
    }
  });

  it('flies on by the lower of the dice, before the gardens give', () => {
    const [start = 0] = route(FOUR);
    const game = dice(on({ ...roll, prowler: start, homes: {} }), 2, 4);
    expect(game.state.prowler).toBe(route(FOUR)[2]);
    expect(game.state.happened.map(({ type }) => type)).toEqual([
      'rolled',
      'prowled',
      'harvest',
    ]);
  });

  it('takes a good from whoever is weaker, and one more for each windmill', () => {
    const game = on({ ...roll, prowler: before(3), hands: hands(RICH) });
    const at = crews(FOUR)[0]?.home ?? [0, 0, 0];
    game.state.homes = {
      [cornerAt(FOUR, at)]: { by: 'p1', windmill: true },
    };
    dice(game, 3, 5);
    const raided = game.state.happened.find((h) => h.type === 'raided');
    expect(raided).toMatchObject({ who: 'p1', strength: 3, against: 0, count: 2 });
    expect(raided?.lost?.reduce((a, b) => a + b, 0)).toBe(2);
    // Only they can see what it was.
    const seen = (p: string | null) =>
      game.view(p).happened.find((h) => h.type === 'raided')?.lost;
    expect(seen('p1')).toEqual(raided?.lost);
    expect(seen('p2')).toBeNull();
    expect(seen(null)).toBeNull();
  });

  it('does nothing to someone equally strong', () => {
    const game = extend(
      on({ ...roll, prowler: before(2), hands: hands(RICH), board: bare() }),
      'p1',
    );
    game.state = { ...game.state, stormships: line(game).slice(0, 2) };
    dice(game, 2, 4);
    expect(game.state.happened.find((h) => h.type === 'raided')).toMatchObject({
      strength: 2,
      against: 2,
      count: 0,
    });
    expect(game.hand('p1')).toEqual(RICH);
    expect(game.step.kind).toBe('act');
  });

  it('gives any good to whoever is stronger, and only then the roll goes on', () => {
    const game = extend(on({ ...roll, prowler: before(1), board: bare() }), 'p1');
    game.state = { ...game.state, stormships: line(game).slice(0, 2) };
    dice(game, 1, 3);
    expect(game.step).toMatchObject({ kind: 'golden', owes: { p1: 1 } });
    // Nobody learns how much of everything the others hold.
    expect(Math.max(...(game.view('p2').stock ?? []))).toBe(2);
    // The golden gardens would ask the same of them right after it.
    const after: SkyfolkState = {
      ...game.state,
      step: { kind: 'golden', owes: { p1: 1 }, number: 4, next: { kind: 'act' } },
    };
    expect(stepKey(after)).not.toBe(stepKey(game.state));
    const asked = (s: SkyfolkState) => questionOf(skyfolk.viewFor(s, 'p1'));
    expect(asked(after)).not.toBe(asked(game.state));
    game.do('p1', { type: 'pick', goods: [0, 0, 0, 0, 1] });
    expect(game.hand('p1')).toEqual([0, 0, 0, 0, 1]);
    expect(game.state.happened.at(-1)?.type).toBe('harvest');
    expect(game.step).toEqual({ kind: 'act' });
  });

  it('attacks on anyone’s roll, but nobody in the quiet place of the large map', () => {
    const map = 'roost-6';
    const { calm = [0, 0] } = chartOf(map).plan.raids ?? {};
    const quiet = placeOf(map, calm);
    const way = route(map);
    const game = on({ hands: hands(RICH) }, 6);
    const s = draft(game.state);
    s.prowler = way[(way.indexOf(quiet) + 13) % 14] ?? 0;
    const corner = chartOf(map).land.hexes[quiet]?.corners[0] ?? -1;
    s.homes = { [corner]: { by: 'p2', windmill: false } };
    expect(prowl(s, [1, 6])).toEqual({});
    expect(s.prowler).toBe(quiet);
    expect(s.happened.some(({ type }) => type === 'raided')).toBe(false);
  });

  it('comes before a 7, which takes a good from anyone and moves no storm', () => {
    const [start = 0] = route(FOUR);
    const all: Record<string, Goods> = { ...hands(none()), p2: RICH, p3: RICH };
    const game = dice(on({ ...roll, prowler: start, homes: {}, hands: all }), 1, 6);
    expect(game.step.kind).toBe('discard');
    game.do('p2', { type: 'return', goods: [3, 3, 1, 0, 0] });
    game.do('p3', { type: 'return', goods: [3, 3, 1, 0, 0] });
    // Whoever has nothing isn’t there to take from.
    expect(game.step).toEqual({ kind: 'steal', from: ['p2', 'p3'] });
    game.do('p1', { type: 'steal', from: 'p3' });
    expect(game.hand('p1').reduce((a, b) => a + b, 0)).toBe(1);
    expect(game.step).toEqual({ kind: 'act' });
  });

  /** The map with nothing that grows, so that only the raiders change a hand. */
  function bare() {
    const { board } = on().state;
    return {
      ...board,
      gardens: board.gardens.map((garden) =>
        garden.kind === 'sky' ? garden : { ...garden, number: null },
      ),
    };
  }
});

describe('an attack on the roost', () => {
  it('takes a line that has got there, in a turn after the roll', () => {
    const game = extend(on(), 'p1', 3);
    expect(game.refusal('p1', { type: 'attack' })).toBe('too_far');
    const there = ready(3);
    expect(skyfolk.legalIntents(there.state, 'p1')).toContainEqual({ type: 'attack' });
    there.state = { ...there.state, step: { kind: 'roll' }, rolled: false };
    expect(there.refusal('p1', { type: 'attack' })).toBe('not_now');
  });

  it('drives raiders out of one lair when the stormships are more, and ends the turn', () => {
    const game = ready(3);
    const before = line(game);
    attack(game, 2);
    expect(game.state.roosts?.p1?.lairs).toBe(2);
    expect(line(game)).toEqual(before);
    expect(game.state.turn).toBe('p2');
    // A lair alone is no point.
    expect(pointsOf(game.state, 'p1')).toBe(1);
  });

  it('costs the airship nearest to the roost when both are equal, and two when weaker', () => {
    for (const [strength, lost] of [
      [3, 1],
      [4, 2],
      [6, 2],
    ] as const) {
      const game = ready(3);
      const before = line(game);
      attack(game, strength);
      expect(line(game)).toEqual(before.slice(0, -lost));
      expect(game.state.roosts?.p1?.lairs).toBe(3);
      expect(stormshipsOf(game.state, 'p1')).toHaveLength(3);
      expect(canAttack(game.state, 'p1')).toBe(false);
      // The line goes on to the roost again.
      extend(game, 'p1');
      expect(canAttack(game.state, 'p1')).toBe(true);
    }
  });

  it('takes stormships too', () => {
    const game = ready(99);
    const count = line(game).length;
    // Seven or more always win, so this line is mostly plain airships at the front.
    game.state = { ...game.state, stormships: line(game).slice(-3) };
    attack(game, 6);
    expect(game.state.stormships).toHaveLength(1);
    expect(line(game)).toHaveLength(count - 2);
  });

  it('frees the home with the last lair: it counts, and grows like any other', () => {
    const game = ready(4);
    const { roosts = {} } = game.state;
    const { p1 } = roosts;
    if (p1 === undefined) throw new Error('no roost');
    game.state = {
      ...game.state,
      roosts: { ...roosts, p1: { ...p1, lairs: 1 } },
    };
    attack(game, 1);
    expect(game.state.homes[p1.at]).toEqual({ by: 'p1', windmill: false });
    expect(pointsOf(game.state, 'p1')).toBe(2);
    expect(piecesLeft(game.state, 'p1', 'cottage')).toBe(3);
    expect(canAttack(game.state, 'p1')).toBe(false);
    expect(placesFor(game.state, 'p1', 'windmill')).toContain(p1.at);
    // The others still have theirs to win back.
    expect(game.state.prowler).not.toBeNull();
    expect(game.state.turn).toBe('p2');
  });

  it('sends the fleet away once every home is free', () => {
    const game = ready(4);
    const free = Object.fromEntries(
      Object.entries(game.state.roosts ?? {}).map(([p, roost]) => [
        p,
        { ...roost, lairs: p === 'p1' ? 1 : 0 },
      ]),
    );
    game.state = { ...game.state, roosts: free };
    attack(game, 1);
    expect(game.state.prowler).toBeNull();
    dice(game, 2, 4);
    expect(game.state.happened.some(({ type }) => type === 'raided')).toBe(false);
    expect(game.step.kind).toBe('act');
  });
});

describe('winning', () => {
  /** Windmills enough for ten points and more, far from each other or not. */
  const rich = (game: Game, count: number) => {
    const homes = { ...game.state.homes };
    for (const at of firstCorners(game.state).slice(0, count))
      homes[at] = { by: 'p1', windmill: true };
    game.state = { ...game.state, homes };
    return game;
  };

  it('takes the home as well as the points', () => {
    const game = rich(ready(4), 5);
    game.do('p1', { type: 'end' });
    expect(pointsOf(game.state, 'p1')).toBeGreaterThanOrEqual(10);
    expect(game.step.kind).not.toBe('over');
  });

  it('comes at once when the home that is freed is the last thing missing', () => {
    const game = ready(4);
    const { roosts = {} } = game.state;
    game.state = {
      ...game.state,
      roosts: Object.fromEntries(
        Object.entries(roosts).map(([p, roost]) => [p, { ...roost, lairs: 1 }]),
      ),
    };
    rich(game, 4);
    expect(pointsOf(game.state, 'p1')).toBe(9);
    attack(game, 1);
    expect(game.step).toEqual({ kind: 'over', winner: 'p1' });
  });
});

it('finds every place of the crews at its corner or edge', () => {
  for (const map of [FOUR, 'roost-6'] as const) {
    const { land } = chartOf(map);
    for (const { home, ship, landing, roost } of crews(map)) {
      expect(land.edges[edgeAt(map, ship)]?.ends).toContain(cornerAt(map, home));
      const corners = [home, landing, roost].map((side) => cornerAt(map, side));
      expect(new Set(corners).size).toBe(3);
    }
  }
});
