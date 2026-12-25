import { describe, expect, it } from 'vitest';

import { longestRoute } from './island';
import { skyfolk } from './rules';
import { Game } from './testing';
import type { Goods } from './types';

const before = { step: { kind: 'roll' }, rolled: false } as const;
const CARD: Goods = [0, 0, 1, 1, 1];
const RICH: Goods = [4, 4, 4, 4, 4];

describe('cards', () => {
  it('are played one a turn, and never in the turn they were bought', () => {
    const g = new Game({
      hands: { p1: CARD },
      cards: { p1: ['gathering', 'gathering'] },
      deck: ['windfall'],
    });
    g.do('p1', { type: 'buy' });
    expect(
      g.refusal('p1', { type: 'play', card: 'windfall', goods: [2, 0, 0, 0, 0] }),
    ).toBe('not_playable');
    g.do('p1', { type: 'play', card: 'gathering', good: 0 });
    expect(g.refusal('p1', { type: 'play', card: 'gathering', good: 1 })).toBe(
      'not_playable',
    );
    expect(g.state.cards.p1?.map((c) => c.kind)).toEqual(['gathering', 'windfall']);
  });

  it('plays the older of two alike, not the one just bought', () => {
    const g = new Game({
      hands: { p1: CARD },
      cards: { p1: ['stormcaller'] },
      deck: ['stormcaller'],
    });
    g.do('p1', { type: 'buy' }).do('p1', { type: 'play', card: 'stormcaller' });
    expect(g.state.cards.p1).toEqual([{ kind: 'stormcaller', turn: 3 }]);
  });

  it('run out', () => {
    const g = new Game({ hands: { p1: CARD }, deck: [] });
    expect(g.refusal('p1', { type: 'buy' })).toBe('no_cards');
  });

  it('are nobody else’s to play', () => {
    const g = new Game({ cards: { p2: ['stormcaller'] } });
    expect(g.refusal('p1', { type: 'play', card: 'stormcaller' })).toBe('not_playable');
    expect(g.refusal('p2', { type: 'play', card: 'stormcaller' })).toBe('not_your_turn');
  });
});

describe('a Stormcaller', () => {
  it('sends the storm before the dice, which still come', () => {
    const g = new Game({
      ...before,
      cards: { p1: ['stormcaller', 'stormcaller'] },
      cottages: { p2: [18] },
      hands: { p2: [0, 0, 0, 9, 0] },
    });
    g.do('p1', { type: 'play', card: 'stormcaller' }).do('p1', { type: 'storm', to: 9 });
    // Nobody returns anything: that is only for a 7.
    expect(g.hand('p2')[3]).toBe(8);
    expect(g.step.kind).toBe('roll');
    g.roll('p1', 7);
    expect(g.step.kind).toBe('discard');
    g.do('p2', { type: 'return', goods: [0, 0, 0, 4, 0] });
    g.do('p1', { type: 'storm', to: 3 });
    expect(g.refusal('p1', { type: 'play', card: 'stormcaller' })).toBe('not_playable');
  });
});

describe('Bridge builders', () => {
  const play = { type: 'play', card: 'builders' } as const;

  it('build two bridges for nothing', () => {
    const g = new Game({ cards: { p1: ['builders'] }, cottages: { p1: [18] } });
    g.do('p1', play);
    expect(g.refusal('p1', { type: 'end' })).toBe('not_now');
    expect(g.refusal('p1', { type: 'build', what: 'windmill', at: 18 })).toBe('not_now');
    g.do('p1', { type: 'build', what: 'bridge', at: 22 });
    // The second may go on from the first.
    g.do('p1', { type: 'build', what: 'bridge', at: 24 });
    expect(g.step.kind).toBe('act');
    expect(g.hand('p1')).toEqual([0, 0, 0, 0, 0]);
  });

  it('come before the dice too', () => {
    const g = new Game({
      ...before,
      cards: { p1: ['builders'] },
      cottages: { p1: [18] },
    });
    g.do('p1', play).do('p1', { type: 'build', what: 'bridge', at: 22 });
    g.do('p1', { type: 'build', what: 'bridge', at: 24 });
    expect(g.step.kind).toBe('roll');
  });

  it('build one with the last bridge or the last place, and none with neither', () => {
    const fourteen = Array.from({ length: 14 }, (_, i) => i);
    const g = new Game({ cards: { p1: ['builders'] }, bridges: { p1: fourteen } });
    g.do('p1', play);
    expect(g.step).toEqual({ kind: 'bridges', left: 1 });
    g.do('p1', { type: 'build', what: 'bridge', at: 16 });
    expect(g.step.kind).toBe('act');
    const none = new Game({
      cards: { p1: ['builders'] },
      bridges: { p1: [...fourteen, 14] },
    });
    expect(none.refusal('p1', play)).toBe('not_playable');
    // Shut in at corner 0: beyond corner 1 and corner 5 others live.
    const shut = new Game({
      cards: { p1: ['builders'] },
      cottages: { p2: [1, 5] },
      bridges: { p1: [0] },
    });
    shut.do('p1', play).do('p1', { type: 'build', what: 'bridge', at: 5 });
    expect(shut.step.kind).toBe('act');
  });
});

describe('Windfall', () => {
  const take = (goods: Goods) => ({ type: 'play', card: 'windfall', goods }) as const;

  it('takes any two goods, alike or not', () => {
    const g = new Game({ cards: { p1: ['windfall'] } });
    expect(g.refusal('p1', take([1, 0, 0, 0, 0]))).toBe('wrong_number');
    expect(g.refusal('p1', take([1, 1, 1, 0, 0]))).toBe('wrong_number');
    expect(g.refusal('p1', take([0, 0, 0, 0, 2]))).toBeNull();
    g.do('p1', take([1, 0, 0, 0, 1]));
    expect(g.hand('p1')).toEqual([1, 0, 0, 0, 1]);
  });

  it('takes the last good, and can’t be played when there is none', () => {
    const all: Goods = [19, 19, 19, 19, 18];
    const g = new Game({ cards: { p1: ['windfall'] }, hands: { p2: all } });
    expect(g.refusal('p1', take([1, 0, 0, 0, 0]))).toBe('no_supply');
    g.do('p1', take([0, 0, 0, 0, 1]));
    const empty = new Game({
      cards: { p1: ['windfall'] },
      hands: { p2: [19, 19, 19, 19, 19] },
    });
    expect(empty.refusal('p1', take([0, 0, 0, 0, 1]))).toBe('not_playable');
  });
});

it('gathers all of one good from everyone', () => {
  const g = new Game({
    cards: { p1: ['gathering'] },
    hands: { p1: [1, 0, 0, 0, 0], p2: [3, 1, 0, 0, 0], p3: [2, 0, 5, 0, 0] },
  });
  g.do('p1', { type: 'play', card: 'gathering', good: 0 });
  expect(g.state.happened.at(-1)).toMatchObject({ from: { p2: 3, p3: 2 } });
  expect(g.state.happened.at(-1)).not.toHaveProperty('from.p1');
  expect([g.hand('p1'), g.hand('p2'), g.hand('p3')]).toEqual([
    [6, 0, 0, 0, 0],
    [0, 1, 0, 0, 0],
    [0, 0, 5, 0, 0],
  ]);
});

describe('the storm circle', () => {
  const call = (callers: Record<string, number>, circle: string | null = null) =>
    new Game({ cards: { p1: ['stormcaller'] }, callers, circle }).do('p1', {
      type: 'play',
      card: 'stormcaller',
    });

  it('goes to the first with three Stormcallers', () => {
    expect(call({ p1: 1 }).state.circle).toBeNull();
    expect(call({ p1: 2 }).view('p2')).toMatchObject({ circle: 'p1', points: { p1: 2 } });
  });

  it('changes hands only for more', () => {
    expect(call({ p1: 2, p2: 3 }, 'p2').state.circle).toBe('p2');
    expect(call({ p1: 3, p2: 3 }, 'p2').state.circle).toBe('p1');
  });
});

describe('the longest route', () => {
  /** Corners 0 to 5 around the first garden, and on along the coast. */
  const FIVE = [0, 1, 2, 3, 4];

  it('counts a way that never uses a bridge twice, whichever way it turns', () => {
    const length = (bridges: number[], cottages = {}) =>
      longestRoute(new Game({ bridges: { p1: bridges }, cottages }).state, 'p1').length;
    expect(length([])).toBe(0);
    expect(length(FIVE)).toBe(5);
    // Once around a garden is six.
    expect(length([...FIVE, 5])).toBe(6);
    // A side way counts only once.
    expect(length([...FIVE, 16])).toBe(5);
    expect(length([...FIVE, 6])).toBe(6);
    // Your own home is no obstacle, someone else’s is.
    expect(length(FIVE, { p1: [2] })).toBe(5);
    expect(length(FIVE, { p2: [2] })).toBe(3);
    expect(length(FIVE, { p2: [0] })).toBe(5);
    // Round a garden and through someone’s home: the way starts and ends there.
    expect(length([...FIVE, 5], { p2: [0] })).toBe(6);
  });

  it('is worth two points from five bridges on', () => {
    const g = new Game({ bridges: { p1: [0, 1, 2, 3] }, hands: { p1: [1, 1, 0, 0, 0] } });
    expect(g.state.route).toBeNull();
    g.do('p1', { type: 'build', what: 'bridge', at: 4 });
    expect(g.view(null)).toMatchObject({ route: 'p1', points: { p1: 2 } });
  });

  it('changes hands only for a longer one', () => {
    const g = new Game({
      bridges: { p1: [38, 39, 40, 41], p2: FIVE },
      route: 'p2',
      hands: { p1: [2, 2, 0, 0, 0] },
    });
    g.do('p1', { type: 'build', what: 'bridge', at: 24 });
    expect(g.state.route).toBe('p2');
    g.do('p1', { type: 'build', what: 'bridge', at: 22 });
    expect(g.state.route).toBe('p1');
  });

  /** p1 builds a cottage at corner 2, in the middle of p2’s route. */
  const cut = (others: { p2?: number[]; p3?: number[]; p1?: number[] }) => {
    const g = new Game({
      bridges: { ...others, p1: [16, ...(others.p1 ?? [])] },
      route: 'p2',
      hands: { p1: [1, 1, 1, 1, 0] },
    });
    return g.do('p1', { type: 'build', what: 'cottage', at: 2 }).state.route;
  };
  /** Corners 0-1-2-3-4-7. */
  const LINE = [0, 1, 2, 3, 7];

  it('is nobody’s when it breaks and no other is long enough', () => {
    expect(cut({ p2: LINE })).toBeNull();
  });

  it('goes to the only one who then has the longest', () => {
    expect(cut({ p2: LINE, p3: [38, 39, 40, 41, 24] })).toBe('p3');
  });

  it('is nobody’s while others tie for it', () => {
    expect(
      cut({
        p2: LINE,
        p3: [38, 39, 40, 41, 24],
        p1: [17, 18, 19, 21],
      }),
    ).toBeNull();
  });

  it('stays when what is left still ties for the longest', () => {
    // From 2 on to 3-4-7-8-9: five are left, as many as p3 has.
    expect(cut({ p2: [1, 2, 3, 7, 8, 9], p3: [38, 39, 40, 41, 24] })).toBe('p2');
  });
});

describe('winning', () => {
  const NINE = { windmills: { p1: [18, 32, 0, 4] }, cottages: { p1: [27] } };

  it('is at once, with ten points in your own turn', () => {
    const g = new Game({
      ...NINE,
      bridges: { p1: [9] },
      hands: { p1: RICH },
    });
    g.do('p1', { type: 'build', what: 'cottage', at: 9 });
    expect(skyfolk.result(g.state)).toEqual({ winners: ['p1'] });
    expect(skyfolk.activePlayers(g.state)).toEqual([]);
    expect(g.refusal('p1', { type: 'end' })).toBe('finished');
  });

  it('counts a landmark the moment it is bought, and shows it only then', () => {
    const g = new Game({
      ...NINE,
      hands: { p1: CARD },
      deck: ['bell-tower'],
      cards: { p2: ['wind-harp'] },
    });
    expect(g.view('p1').landmarks).toBeNull();
    g.do('p1', { type: 'buy' });
    expect(skyfolk.result(g.state)).toEqual({ winners: ['p1'] });
    // At the end everyone’s points are counted.
    expect(g.view('p3')).toMatchObject({
      points: { p1: 10, p2: 1, p3: 0 },
      landmarks: { p1: ['bell-tower'], p2: ['wind-harp'] },
    });
    expect(skyfolk.summarize?.(g.state)).toEqual({ points: { p1: 10, p2: 1, p3: 0 } });
  });

  it('waits for your own turn, and then for no dice', () => {
    const g = new Game({ ...NINE, cards: { p1: ['bell-tower'] }, turn: 'p3' });
    g.do('p3', { type: 'withdraw' });
    expect(skyfolk.result(g.state)).toBeNull();
    g.do('p3', { type: 'end' });
    expect(skyfolk.result(g.state)).toEqual({ winners: ['p1'] });
  });

  it('comes with the storm circle before the dice', () => {
    const g = new Game({
      ...before,
      windmills: { p1: [18, 32, 0, 4] },
      callers: { p1: 2 },
      cards: { p1: ['stormcaller'] },
    });
    g.do('p1', { type: 'play', card: 'stormcaller' });
    expect(skyfolk.result(g.state)).toEqual({ winners: ['p1'] });
  });
});
