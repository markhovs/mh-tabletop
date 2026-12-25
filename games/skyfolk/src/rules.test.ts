import { describe, expect, it } from 'vitest';

import { ISLAND } from './land';
import { skyfolk } from './rules';
import { nextAfter } from './state';
import { Game } from './testing';
import type { Goods, SkyfolkState } from './types';

const RICH: Goods = [4, 4, 4, 4, 4];
const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const last = (g: Game, type: string) => g.state.happened.findLast((h) => h.type === type);

/*
 * Places on the island that the tests use. Around the topmost row's first two
 * gardens the corners run 0-1-2-3-4-5 and 4-7-8-9-6-5, with bridges 0 to 5
 * along the first. The middle garden is 9, with corners 18, 19, 20, 32, 31, 30.
 */

describe('the start', () => {
  const start = (n: number, seed = 'start', board = 'free') =>
    skyfolk.create(people(n), seed, { board }, null, 'p2');
  const go = (s: SkyfolkState, p: string, intent: Parameters<Game['do']>[1]) => {
    const next = skyfolk.apply(s, p, intent);
    if (!next.ok) throw new Error(next.error.message);
    return next.state;
  };

  it('shows everyone the island, which only the host may have laid again', () => {
    const s = start(3);
    expect(skyfolk.activePlayers(s)).toEqual(['p2']);
    expect(skyfolk.apply(s, 'p1', { type: 'again' }).ok).toBe(false);
    expect(skyfolk.apply(s, 'p1', { type: 'begin' }).ok).toBe(false);
    const again = go(s, 'p2', { type: 'again' });
    expect(again.board).not.toEqual(s.board);
    expect(again.board.gardens[again.storm]?.good).toBeNull();
  });

  /** Everyone throws for the first turn, whoever is asked last first, until one wins. */
  const throwAll = (s: SkyfolkState): SkyfolkState => {
    const by = s.step.kind === 'first' ? skyfolk.activePlayers(s).at(-1) : undefined;
    return by === undefined ? s : throwAll(go(s, by, { type: 'roll' }));
  };

  it('lets everyone throw for the first turn, in any order, once each', () => {
    let s = go(start(3), 'p2', { type: 'begin' });
    expect(skyfolk.activePlayers(s)).toEqual(people(3));
    s = go(s, 'p3', { type: 'roll' });
    expect(skyfolk.activePlayers(s)).toEqual(['p1', 'p2']);
    expect(skyfolk.apply(s, 'p3', { type: 'roll' }).ok).toBe(false);
    expect(skyfolk.apply(s, 'p1', { type: 'place', at: 0 }).ok).toBe(false);
    expect(skyfolk.apply(s, 'p1', { type: 'end' }).ok).toBe(false);
    const threw = s.happened.at(-1);
    if (threw?.type !== 'threw' || s.step.kind !== 'first') throw new Error('no dice');
    expect(threw.by).toBe('p3');
    expect(s.step.thrown).toEqual({ p3: threw.dice });
  });

  it('begins with whoever throws highest; only those who tie throw again', () => {
    const rounds = new Set<number>();
    for (let i = 0; i < 60; i++) {
      let s = go(start(4, `first-${i}`), 'p2', { type: 'begin' });
      let [left, round] = [people(4), 0];
      while (s.step.kind === 'first') {
        expect(s.step.round).toBe(round);
        expect(skyfolk.activePlayers(s)).toEqual(left);
        const sums: Record<string, number> = {};
        const clock = skyfolk.turnKey(s);
        for (const p of left) {
          expect(skyfolk.turnKey(s)).toBe(clock);
          s = go(s, p, { type: 'roll' });
          const threw = s.happened.findLast((h) => h.type === 'threw');
          if (threw?.by !== p) throw new Error('someone else threw');
          sums[p] = threw.dice[0] + threw.dice[1];
        }
        expect(skyfolk.turnKey(s)).not.toBe(clock);
        left = left.filter((p) => sums[p] === Math.max(...Object.values(sums)));
        round++;
        const last = s.happened.at(-1);
        if (left.length > 1) expect(last).toEqual({ type: 'tied', who: left });
        else
          expect(last).toEqual({ type: 'first', by: left[0], sum: sums[left[0] ?? ''] });
      }
      expect([s.turn]).toEqual(left);
      expect(s.step).toEqual({ kind: 'cottage', placed: 0 });
      rounds.add(round);
    }
    expect(rounds.size).toBeGreaterThan(1);
  });

  it.each([3, 4])('places once round and back again, then the first begins (%i)', (n) => {
    let s = throwAll(go(start(n), 'p2', { type: 'begin' }));
    const first = s.turn;
    const round = Array.from({ length: n }, (_, i) => nextAfter(s, first, i));
    const order: string[] = [];
    while (s.turns === 0) {
      order.push(s.turn);
      for (const kind of ['cottage', 'bridge']) {
        expect(s.step.kind).toBe(kind);
        const [intent] = skyfolk.legalIntents(s, s.turn);
        if (intent === undefined) throw new Error('nowhere to go');
        s = go(s, s.turn, intent);
      }
    }
    expect(order).toEqual([...round, ...round.toReversed()]);
    expect([s.turn, s.step.kind, s.turns]).toEqual([first, 'roll', 1]);
    expect(Object.keys(s.homes)).toHaveLength(2 * n);
  });

  it('keeps homes two bridges apart, and the bridge at its cottage', () => {
    const g = new Game({ step: { kind: 'cottage', placed: 1 }, cottages: { p2: [18] } });
    expect(g.refusal('p1', { type: 'place', at: 18 })).toBe('taken');
    expect(g.refusal('p1', { type: 'place', at: 19 })).toBe('taken');
    g.do('p1', { type: 'place', at: 20 });
    expect(g.refusal('p1', { type: 'place', at: 0 })).toBe('not_beside');
    g.do('p1', { type: 'place', at: 24 });
    expect(g.state.turn).toBe('p2');
  });

  it('brings one good for each garden at the second cottage only', () => {
    const first = new Game({ step: { kind: 'cottage', placed: 0 } });
    first.do('p1', { type: 'place', at: 29 });
    expect(first.hand('p1')).toEqual([0, 0, 0, 0, 0]);
    const second = new Game({ step: { kind: 'cottage', placed: 3 } });
    second.do('p1', { type: 'place', at: 29 });
    // Gardens 8, 12 and 13 grow bloomwood, silk and skyglass.
    expect(second.hand('p1')).toEqual([1, 0, 1, 0, 1]);
    // The Hollow Isle grows nothing.
    const hollow = new Game({ step: { kind: 'cottage', placed: 3 } });
    hollow.do('p1', { type: 'place', at: 20 });
    expect(hollow.hand('p1').reduce((a, b) => a + b)).toBe(2);
  });

  it('has the first homes in place on the first flight', () => {
    for (const n of [3, 4]) {
      const laid = start(n, 'flight', 'first');
      expect(laid.step.kind).toBe('first');
      const s = throwAll(laid);
      expect(s.step.kind).toBe('roll');
      expect(s.turns).toBe(1);
      for (const p of people(n)) {
        expect(skyfolk.viewFor(s, p).points[p]).toBe(2);
        expect(s.hands[p]?.reduce((a, b) => a + b)).toBe(3);
      }
    }
  });
});

describe('a roll', () => {
  // Garden 9 grows amber; which number it has is asked of the island itself.
  const numberOf = (g: Game, hex: number) => g.state.board.gardens[hex]?.number ?? 0;
  const before = { step: { kind: 'roll' }, rolled: false } as const;

  it('brings one good to a cottage and two to a windmill', () => {
    const g = new Game({ ...before, cottages: { p1: [18] }, windmills: { p2: [31] } });
    expect(g.state.board.gardens[9]?.good).toBe(1);
    g.roll('p1', numberOf(g, 9));
    expect(g.hand('p1')[1]).toBe(1);
    expect(g.hand('p2')[1]).toBe(2);
    expect(g.step.kind).toBe('act');
  });

  it('brings nothing from under the storm', () => {
    const g = new Game({ ...before, cottages: { p1: [18] }, storm: 9 });
    g.roll('p1', numberOf(g, 9));
    expect(g.hand('p1')[1]).toBe(0);
  });

  it('brings a good to nobody when there is too little for all', () => {
    const g = new Game({
      ...before,
      cottages: { p1: [18] },
      windmills: { p2: [31] },
      hands: { p3: [0, 17, 0, 0, 0] },
    });
    g.roll('p1', numberOf(g, 9));
    expect([g.hand('p1')[1], g.hand('p2')[1]]).toEqual([0, 0]);
    expect(last(g, 'harvest')).toMatchObject({ short: [1] });
  });

  it('brings what is left to the only one it is for', () => {
    const g = new Game({
      ...before,
      windmills: { p2: [18, 31] },
      hands: { p3: [0, 17, 0, 0, 0] },
    });
    g.roll('p1', numberOf(g, 9));
    expect(g.hand('p2')[1]).toBe(2);
  });

  it('comes before anything but a card', () => {
    const g = new Game({ ...before, hands: { p1: RICH }, cottages: { p1: [18] } });
    expect(g.refusal('p1', { type: 'build', what: 'windmill', at: 18 })).toBe('not_now');
    expect(g.refusal('p1', { type: 'buy' })).toBe('not_now');
    expect(g.refusal('p1', { type: 'supply', trade: [-4, 1, 0, 0, 0] })).toBe('not_now');
    expect(g.refusal('p1', { type: 'end' })).toBe('not_now');
    expect(g.refusal('p2', { type: 'roll' })).toBe('not_your_turn');
    g.roll('p1', 8);
    expect(g.refusal('p1', { type: 'roll' })).toBe('not_now');
  });
});

describe('a 7', () => {
  const before = { step: { kind: 'roll' }, rolled: false } as const;

  it('makes everyone with more than seven goods return half, rounded down', () => {
    const g = new Game({
      ...before,
      hands: { p1: [3, 3, 3, 0, 0], p2: [7, 0, 0, 0, 0], p3: [0, 0, 0, 4, 4] },
      // Cards are not goods.
      cards: { p2: ['stormcaller', 'windfall'] },
    });
    g.roll('p1', 7);
    expect(g.step).toEqual({ kind: 'discard', owes: { p1: 4, p3: 4 } });
    expect(skyfolk.activePlayers(g.state)).toEqual(['p1', 'p3']);
    expect(g.refusal('p1', { type: 'storm', to: 3 })).toBe('not_now');
    expect(g.refusal('p2', { type: 'propose', trade: [1, -1, 0, 0, 0] })).toBe('not_now');
    expect(g.refusal('p3', { type: 'return', goods: [0, 0, 0, 3, 0] })).toBe(
      'wrong_number',
    );
    expect(g.refusal('p3', { type: 'return', goods: [0, 0, 0, 0, 5] })).toBe(
      'wrong_number',
    );
    expect(g.refusal('p3', { type: 'return', goods: [1, 0, 0, 3, 0] })).toBe('not_yours');
    expect(g.refusal('p2', { type: 'return', goods: [3, 0, 0, 0, 0] })).toBe('not_now');
    g.do('p3', { type: 'return', goods: [0, 0, 0, 4, 0] });
    expect(g.hand('p3')).toEqual([0, 0, 0, 0, 4]);
    g.do('p1', { type: 'return', goods: [1, 1, 2, 0, 0] });
    expect(g.step.kind).toBe('storm');
  });

  it('asks for half once, however much is left', () => {
    const g = new Game({ ...before, hands: { p1: [19, 0, 0, 0, 0] } });
    g.roll('p1', 7).do('p1', { type: 'return', goods: [9, 0, 0, 0, 0] });
    expect(g.hand('p1')[0]).toBe(10);
    expect(g.step.kind).toBe('storm');
  });

  it('brings no goods, and sends the storm to another garden', () => {
    const g = new Game({ ...before, cottages: { p1: [18] } }).roll('p1', 7);
    expect(last(g, 'harvest')).toBeUndefined();
    expect(g.refusal('p1', { type: 'storm', to: g.state.storm })).toBe('same_place');
    expect(g.refusal('p1', { type: 'storm', to: 19 })).toBe('nowhere');
    // Your own home at the storm loses nothing.
    g.do('p1', { type: 'storm', to: 9 });
    expect(g.state.storm).toBe(9);
    expect(g.step.kind).toBe('act');
  });

  it('may send the storm back to the Hollow Isle, and steal there too', () => {
    const g = new Game({
      step: { kind: 'storm' },
      storm: 9,
      cottages: { p2: [20] },
      hands: { p2: [0, 0, 1, 0, 0] },
    });
    const hollow = g.state.board.gardens.findIndex((garden) => garden.good === null);
    expect(ISLAND.hexes[hollow]?.corners).toContain(20);
    g.do('p1', { type: 'storm', to: hollow });
    expect(g.hand('p1')).toEqual([0, 0, 1, 0, 0]);
  });

  it('lets you choose whom to steal from when several live there', () => {
    const g = new Game({
      step: { kind: 'storm' },
      cottages: { p2: [18], p3: [31] },
      hands: { p2: [2, 0, 0, 0, 0], p3: [0, 0, 0, 0, 2] },
    });
    g.do('p1', { type: 'storm', to: 9 });
    expect(g.step).toMatchObject({ kind: 'steal' });
    expect(g.refusal('p1', { type: 'steal', from: 'p1' })).toBe('not_there');
    g.do('p1', { type: 'steal', from: 'p3' });
    expect(g.hand('p1')).toEqual([0, 0, 0, 0, 1]);
    expect(g.hand('p3')).toEqual([0, 0, 0, 0, 1]);
    expect(g.step.kind).toBe('act');
  });

  it('never steals from yourself, wherever you live', () => {
    const g = new Game({
      step: { kind: 'storm' },
      cottages: { p1: [18], p2: [31] },
      hands: { p1: [5, 0, 0, 0, 0], p2: [0, 0, 0, 0, 1] },
    }).do('p1', { type: 'storm', to: 9 });
    expect(g.hand('p1')).toEqual([5, 0, 0, 0, 1]);
  });

  it('gets nothing from someone who has nothing', () => {
    const g = new Game({
      step: { kind: 'storm' },
      cottages: { p2: [18] },
      cards: { p2: ['windfall'] },
    });
    g.do('p1', { type: 'storm', to: 9 });
    expect(g.step.kind).toBe('act');
    expect(last(g, 'stolen')).toBeUndefined();
    expect(g.state.cards.p2).toHaveLength(1);
  });

  it('steals any of their goods', () => {
    const stolen = new Set<number>();
    for (let i = 0; i < 80; i++) {
      const g = new Game({
        seed: `steal-${i}`,
        step: { kind: 'storm' },
        cottages: { p2: [18] },
        hands: { p2: [1, 1, 1, 1, 1] },
      }).do('p1', { type: 'storm', to: 9 });
      stolen.add(g.hand('p1').indexOf(1));
    }
    expect([...stolen].sort()).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('building', () => {
  it('costs what it should', () => {
    const g = new Game({
      cottages: { p1: [18] },
      bridges: { p1: [22, 24] },
      hands: { p1: RICH },
    });
    g.do('p1', { type: 'build', what: 'bridge', at: 41 });
    expect(g.hand('p1')).toEqual([3, 3, 4, 4, 4]);
    g.do('p1', { type: 'build', what: 'cottage', at: 20 });
    expect(g.hand('p1')).toEqual([2, 2, 3, 3, 4]);
    g.do('p1', { type: 'build', what: 'windmill', at: 18 });
    expect(g.hand('p1')).toEqual([2, 2, 3, 1, 1]);
    g.do('p1', { type: 'buy' });
    expect(g.hand('p1')).toEqual([2, 2, 2, 0, 0]);
    expect(g.refusal('p1', { type: 'buy' })).toBe('too_poor');
    expect(g.refusal('p1', { type: 'build', what: 'cottage', at: 32 })).toBe('too_poor');
    expect(g.view('p2').points.p1).toBe(3);
  });

  it('joins bridges to your own, but never past someone else’s home', () => {
    const g = new Game({
      cottages: { p1: [18], p2: [20] },
      bridges: { p1: [22, 24] },
      hands: { p1: RICH },
    });
    // 18-19-20 is yours; p2 lives at 20, so 26 and 41 lie beyond.
    for (const at of [41, 25])
      expect(g.refusal('p1', { type: 'build', what: 'bridge', at })).toBe('no_place');
    expect(g.refusal('p1', { type: 'build', what: 'bridge', at: 22 })).toBe('no_place');
    expect(g.refusal('p1', { type: 'build', what: 'bridge', at: 0 })).toBe('no_place');
    g.do('p1', { type: 'build', what: 'bridge', at: 23 });
    g.do('p1', { type: 'build', what: 'bridge', at: 38 });
  });

  it('puts cottages at your bridges and two bridges from every home', () => {
    const g = new Game({
      cottages: { p1: [18], p2: [32] },
      bridges: { p1: [22, 24, 23] },
      hands: { p1: RICH },
    });
    const cottage = (at: number) =>
      g.refusal('p1', { type: 'build', what: 'cottage', at });
    expect(cottage(19)).toBe('no_place');
    expect(cottage(20)).toBe('no_place');
    expect(cottage(0)).toBe('no_place');
    expect(cottage(7)).toBeNull();
  });

  it('turns only your own cottages into windmills, which gives the cottage back', () => {
    const g = new Game({
      cottages: { p1: [0, 2, 4, 9, 11], p2: [31] },
      bridges: { p1: [22, 24] },
      hands: { p1: [9, 9, 9, 9, 9] },
    });
    expect(g.refusal('p1', { type: 'build', what: 'cottage', at: 20 })).toBe('no_pieces');
    expect(g.refusal('p1', { type: 'build', what: 'windmill', at: 31 })).toBe('no_place');
    expect(g.refusal('p1', { type: 'build', what: 'windmill', at: 20 })).toBe('no_place');
    g.do('p1', { type: 'build', what: 'windmill', at: 0 });
    expect(g.refusal('p1', { type: 'build', what: 'windmill', at: 0 })).toBe('no_place');
    g.do('p1', { type: 'build', what: 'cottage', at: 18 });
  });

  it('ends with fifteen bridges and four windmills', () => {
    const mills = new Game({
      cottages: { p1: [18] },
      windmills: { p1: [0, 2, 4, 9] },
      hands: { p1: RICH },
    });
    expect(mills.refusal('p1', { type: 'build', what: 'windmill', at: 18 })).toBe(
      'no_pieces',
    );
    const bridges = new Game({
      bridges: { p1: Array.from({ length: 15 }, (_, i) => i) },
      hands: { p1: RICH },
    });
    expect(bridges.refusal('p1', { type: 'build', what: 'bridge', at: 16 })).toBe(
      'no_pieces',
    );
  });

  it('isn’t stopped by the storm', () => {
    const g = new Game({ cottages: { p1: [18] }, storm: 9, hands: { p1: RICH } });
    g.do('p1', { type: 'build', what: 'windmill', at: 18 });
  });
});

describe('trading with the supply', () => {
  const at = (good: number | null) => {
    const { harbours } = new Game().state.board;
    const edge = harbours.find((h) => h.good === good)?.edge ?? 0;
    return ISLAND.edges[edge]?.ends[0] ?? 0;
  };
  const swap = (g: Game, trade: Goods) => g.refusal('p1', { type: 'supply', trade });

  it('is four for one', () => {
    const g = new Game({ hands: { p1: [8, 3, 0, 0, 0] } });
    expect(swap(g, [-3, 0, 1, 0, 0])).toBe('wrong_rate');
    expect(swap(g, [-4, 0, 2, 0, 0])).toBe('wrong_rate');
    expect(swap(g, [0, 0, 1, 0, 0])).toBe('wrong_rate');
    expect(swap(g, [-4, 0, 0, 0, 0])).toBe('wrong_rate');
    expect(swap(g, [0, -4, 1, 0, 0])).toBe('not_yours');
    expect(swap(g, [-8, 0, 1, 1, 0])).toBeNull();
    g.do('p1', { type: 'supply', trade: [-4, 0, 1, 0, 0] });
    expect(g.hand('p1')).toEqual([4, 3, 1, 0, 0]);
  });

  it('is three for one at a harbour for anything, two at the harbour of a good', () => {
    const any = new Game({ cottages: { p1: [at(null)] }, hands: { p1: RICH } });
    expect(swap(any, [-3, 0, 0, 0, 1])).toBeNull();
    expect(swap(any, [-2, 0, 0, 0, 1])).toBe('wrong_rate');
    const own = new Game({ windmills: { p1: [at(3)] }, hands: { p1: RICH } });
    expect(swap(own, [0, 0, 0, -2, 1])).toBeNull();
    expect(swap(own, [-2, 0, 0, 0, 1])).toBe('wrong_rate');
    expect(swap(own, [-4, 0, 0, 0, 1])).toBeNull();
    const both = new Game({
      cottages: { p1: [at(3), at(null)] },
      hands: { p1: RICH },
    });
    expect(swap(both, [-3, 0, 1, -2, 1])).toBeNull();
  });

  it('knows no harbour of someone else, but one you have just reached', () => {
    const [edge = 0] = ISLAND.corners[at(null)]?.edges ?? [];
    const g = new Game({ hands: { p1: RICH }, bridges: { p1: [edge] } });
    expect(swap(g, [-3, 0, 0, 0, 1])).toBe('wrong_rate');
    g.do('p1', { type: 'build', what: 'cottage', at: at(null) });
    expect(swap(g, [-3, 0, 0, 0, 1])).toBeNull();
    const theirs = new Game({ cottages: { p2: [at(null)] }, hands: { p1: RICH } });
    expect(swap(theirs, [-3, 0, 0, 0, 1])).toBe('wrong_rate');
  });

  it('needs the supply to have it', () => {
    const g = new Game({ hands: { p1: RICH, p2: [0, 0, 0, 0, 15] } });
    expect(swap(g, [-4, 0, 0, 0, 1])).toBe('no_supply');
  });
});

describe('trading with others', () => {
  const table = () =>
    new Game({
      hands: { p1: [2, 0, 0, 0, 0], p2: [0, 2, 0, 0, 0], p3: [0, 1, 1, 0, 0] },
    });

  it('is one offer, everyone’s answer, and a choice', () => {
    const g = table().do('p1', { type: 'offer', trade: [-1, 1, 0, 0, 0] });
    const id = g.state.talk.offer?.id ?? 0;
    expect(skyfolk.optionalPlayers?.(g.state)).toEqual(['p2', 'p3']);
    g.do('p2', { type: 'answer', offer: id, yes: true });
    g.do('p3', { type: 'answer', offer: id, yes: true });
    // Nothing changes hands until p1 picks one of them.
    expect(g.hand('p1')).toEqual([2, 0, 0, 0, 0]);
    g.do('p1', { type: 'deal', with: 'p3', trade: [-1, 1, 0, 0, 0] });
    expect(g.hand('p1')).toEqual([1, 1, 0, 0, 0]);
    expect(g.hand('p3')).toEqual([1, 0, 1, 0, 0]);
    expect(g.state.talk).toEqual({ offer: null, answers: {} });
    expect(last(g, 'traded')).toMatchObject({ by: 'p1', with: 'p3' });
  });

  it('takes ideas of the others, asked or not', () => {
    const g = table().do('p2', { type: 'propose', trade: [-2, 1, 0, 0, 0] });
    g.do('p1', { type: 'deal', with: 'p2', trade: [-2, 1, 0, 0, 0] });
    expect(g.hand('p1')).toEqual([0, 1, 0, 0, 0]);
    const h = table().do('p2', { type: 'propose', trade: [-2, 1, 0, 0, 0] });
    h.do('p1', { type: 'decline', with: 'p2' });
    expect(h.state.talk.answers).toEqual({});
    h.do('p3', { type: 'propose', trade: [-1, 0, 1, 0, 0] }).do('p3', {
      type: 'retract',
    });
    expect(h.state.talk.answers).toEqual({});
  });

  it('is never a gift, and never a good for itself', () => {
    const g = table();
    for (const trade of [
      [-1, 0, 0, 0, 0],
      [0, 1, 0, 0, 0],
      [0, 0, 0, 0, 0],
    ] as Goods[]) {
      expect(g.refusal('p1', { type: 'offer', trade })).toBe('no_gift');
      expect(g.refusal('p2', { type: 'propose', trade })).toBe('no_gift');
    }
  });

  it('is only with whoever’s turn it is, and only with goods you have', () => {
    const g = table();
    expect(g.refusal('p2', { type: 'offer', trade: [1, -1, 0, 0, 0] })).toBe(
      'not_your_turn',
    );
    expect(g.refusal('p1', { type: 'propose', trade: [-1, 1, 0, 0, 0] })).toBe(
      'your_turn',
    );
    expect(g.refusal('p1', { type: 'offer', trade: [1, 0, -1, 0, 0] })).toBe('not_yours');
    expect(g.refusal('p2', { type: 'propose', trade: [0, 0, 1, 0, -1] })).toBe(
      'not_yours',
    );
    g.do('p1', { type: 'offer', trade: [-1, 0, 1, 0, 0] });
    const offer = g.state.talk.offer?.id ?? 0;
    expect(g.refusal('p2', { type: 'answer', offer, yes: true })).toBe('not_yours');
    expect(g.refusal('p2', { type: 'answer', offer, yes: false })).toBeNull();
  });

  it('never agrees to something that has changed meanwhile', () => {
    const g = table().do('p1', { type: 'offer', trade: [-1, 1, 0, 0, 0] });
    const old = g.state.talk.offer?.id ?? 0;
    g.do('p1', { type: 'offer', trade: [-2, 1, 0, 0, 0] });
    expect(g.refusal('p2', { type: 'answer', offer: old, yes: true })).toBe('changed');
    g.do('p2', { type: 'answer', offer: old + 1, yes: true });
    expect(g.refusal('p1', { type: 'deal', with: 'p2', trade: [-1, 1, 0, 0, 0] })).toBe(
      'changed',
    );
    g.do('p2', { type: 'propose', trade: [-1, 1, 0, 0, 0] });
    expect(g.refusal('p1', { type: 'deal', with: 'p2', trade: [-2, 1, 0, 0, 0] })).toBe(
      'changed',
    );
    expect(g.refusal('p1', { type: 'deal', with: 'p3', trade: [-2, 1, 0, 0, 0] })).toBe(
      'changed',
    );
  });

  it('doesn’t tell anyone what whoever’s turn it is lacks', () => {
    const g = table().do('p2', { type: 'propose', trade: [0, 1, 0, 0, -3] });
    expect(g.state.talk.answers.p2).toBeDefined();
    expect(g.refusal('p1', { type: 'deal', with: 'p2', trade: [0, 1, 0, 0, -3] })).toBe(
      'not_yours',
    );
  });

  it('is off when the other no longer has the goods', () => {
    const trade: Goods = [0, 0, 0, 1, -1];
    const g = new Game({
      hands: { p1: [0, 0, 0, 0, 1] },
      talk: { offer: null, answers: { p2: { kind: 'trade', trade } } },
    });
    expect(g.refusal('p1', { type: 'deal', with: 'p2', trade })).toBe('not_theirs');
  });

  it('ends with the turn', () => {
    const g = table().do('p1', { type: 'offer', trade: [-1, 1, 0, 0, 0] });
    g.do('p1', { type: 'end' });
    expect(g.state.turn).toBe('p2');
    expect(g.state.talk).toEqual({ offer: null, answers: {} });
    expect(g.refusal('p3', { type: 'propose', trade: [-1, 1, 0, 0, 0] })).toBe('not_now');
  });
});
