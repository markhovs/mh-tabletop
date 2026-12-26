/** Games of five and six: the larger island, and turns in pairs. */
import { describe, expect, it } from 'vitest';

import { boxFor, NOBODY } from './content';
import { firstFlight } from './first-flight';
import { none, total } from './goods';
import { homesOf, neighbours, ratesOf } from './island';
import { LARGE } from './land';
import { skyfolk } from './rules';
import { pointsOf, supplyOf } from './state';
import { Game } from './testing';
import type { Goods, SkyfolkState } from './types';

const RICH: Goods = [4, 4, 4, 4, 4];
const second = (given: ConstructorParameters<typeof Game>[0] = {}) =>
  new Game({ count: 6, hands: { p1: RICH, p4: RICH }, ...given }).do('p1', {
    type: 'end',
  });

describe('a pair of turns', () => {
  it.each([
    [5, 'p1 p4 p2 p5 p3 p1 p4 p2 p5 p3 p1'],
    [6, 'p1 p4 p2 p5 p3 p6 p4 p1 p5 p2 p6 p3 p1'],
  ] as const)(
    'goes to the third to the left, then on by one: %i players',
    (count, order) => {
      const g = new Game({ count });
      const turns = [g.state.turn];
      while (turns.length < order.split(' ').length) {
        if (g.step.kind === 'roll') g.roll(g.state.turn, 2);
        g.do(g.state.turn, { type: 'end' });
        turns.push(g.state.turn);
      }
      expect(turns.join(' ')).toBe(order);
    },
  );

  it('is a turn of its own for three or four', () => {
    for (const count of [3, 4] as const) {
      const g = new Game({ count }).do('p1', { type: 'end' });
      expect([g.state.turn, g.step.kind, g.view('p2').second]).toEqual([
        'p2',
        'roll',
        false,
      ]);
    }
  });

  it('has no dice in its second part, and dice again after it', () => {
    const g = second();
    expect([g.state.turn, g.step.kind, g.view('p2').second]).toEqual(['p4', 'act', true]);
    expect(g.refusal('p4', { type: 'roll' })).toBe('not_now');
    g.do('p4', { type: 'end' });
    expect([g.state.turn, g.step.kind, g.view('p2').second]).toEqual([
      'p2',
      'roll',
      false,
    ]);
  });

  it('builds, buys and trades with the supply in its second part', () => {
    const [edge = 0] = LARGE.corners[43]?.edges ?? [];
    const g = second({ cottages: { p4: [43] }, deck: ['stormcaller'] });
    g.do('p4', { type: 'build', what: 'bridge', at: edge })
      .do('p4', { type: 'build', what: 'windmill', at: 43 })
      .do('p4', { type: 'buy' });
    const rich = second();
    rich.do('p4', { type: 'supply', trade: [-4, 1, 0, 0, 0] });
    expect(rich.hand('p4')).toEqual([0, 5, 4, 4, 4]);
  });

  it('trades with nobody else in its second part', () => {
    const g = second();
    const trade: Goods = [-1, 1, 0, 0, 0];
    expect(g.refusal('p4', { type: 'offer', trade })).toBe('only_supply');
    expect(g.refusal('p1', { type: 'propose', trade })).toBe('not_now');
    expect(skyfolk.optionalPlayers?.(g.state)).toEqual([]);
    const legal = skyfolk.legalIntents(g.state, 'p4').map(({ type }) => type);
    expect(legal).toContain('supply');
    expect(legal).not.toContain('offer');
  });

  it('plays a card in either part, but not in the one it was bought in', () => {
    const g = second({ deck: ['stormcaller'] }).do('p4', { type: 'buy' });
    expect(g.refusal('p4', { type: 'play', card: 'stormcaller' })).toBe('not_playable');
    g.do('p4', { type: 'end' });
    for (const next of ['p2', 'p5', 'p3', 'p6']) {
      if (g.step.kind === 'roll') g.roll(next, 2);
      g.do(next, { type: 'end' });
    }
    expect(g.refusal('p4', { type: 'play', card: 'stormcaller' })).toBeNull();
    const played = second({ cards: { p4: ['stormcaller', 'stormcaller'] } })
      .do('p4', { type: 'play', card: 'stormcaller' })
      .do('p4', { type: 'storm', to: 5 });
    // The storm over, their turn goes on without dice.
    expect(played.step.kind).toBe('act');
    expect(played.refusal('p4', { type: 'play', card: 'stormcaller' })).toBe(
      'not_playable',
    );
  });

  it('may be won in either part, at once', () => {
    const [edge = 0] = LARGE.corners[43]?.edges ?? [];
    const near = { windmills: { p4: [0, 8, 20] }, cottages: { p4: [43] }, circle: 'p4' };
    const g = second({ ...near, bridges: { p4: [edge] } });
    expect(pointsOf(g.state, 'p4')).toBe(9);
    g.do('p4', { type: 'build', what: 'windmill', at: 43 });
    expect(g.step).toEqual({ kind: 'over', winner: 'p4' });
    // With enough points already, it ends as the second part begins.
    const there = second({ ...near, windmills: { p4: [0, 8, 20, 30] } });
    expect(there.step).toEqual({ kind: 'over', winner: 'p4' });
  });

  it('passes for whoever is away', () => {
    const g = second();
    expect(skyfolk.activePlayers(g.state)).toEqual(['p4']);
    expect(skyfolk.autoMove?.(g.state, 'p4')).toEqual({ type: 'end' });
  });
});

it('leaves homes to nobody only with five on the first flight', () => {
  for (const [count, homes, nobodys] of [
    [3, 6, 0],
    [4, 8, 0],
    [5, 12, 2],
    [6, 12, 0],
  ] as const) {
    const players = Array.from({ length: count }, (_, i) => `p${i + 1}`);
    const s = skyfolk.create(players, 'homes', { board: 'first' });
    expect(Object.keys(s.homes)).toHaveLength(homes);
    expect(homesOf(s, NOBODY, false)).toHaveLength(nobodys);
    expect(Object.keys(s.bridges)).toHaveLength(2 * count);
  }
});

it('starts three on the first flight at the first three places', () => {
  const places = firstFlight(3).homes.slice(0, 3).flat();
  for (let i = 0; i < 20; i++) {
    const s = skyfolk.create(['a', 'b', 'c'], `s${i}`, { board: 'first' });
    for (const { cottage } of places) expect(s.homes[cottage]).toBeDefined();
  }
});

describe('a table of five or six', () => {
  it('has 24 of each good', () => {
    const { state } = new Game({ count: 5, hands: { p1: RICH } });
    expect(supplyOf(state)).toEqual([20, 20, 20, 20, 20]);
  });

  it('lets a home at two harbours use both', () => {
    const { board } = firstFlight(6);
    const [edge = 0, next = 0] = LARGE.coast.slice(13);
    const corner =
      LARGE.edges[edge]?.ends.find((at) => LARGE.edges[next]?.ends.includes(at)) ?? -1;
    const both = {
      ...board,
      harbours: [
        { edge, good: null },
        { edge: next, good: 2 as const },
      ],
    };
    const g = new Game({ count: 6, board: both, cottages: { p1: [corner] } });
    expect(ratesOf(g.state, 'p1')).toEqual([3, 3, 2, 3, 3]);
  });

  it('starts the storm on either Hollow Isle', () => {
    const at = Array.from({ length: 40 }, (_, i) => {
      const s = skyfolk.create(['a', 'b', 'c', 'd', 'e'], `s${i}`, { board: 'first' });
      expect(s.board.gardens[s.storm]?.good).toBeNull();
      return s.storm;
    });
    expect(new Set(at)).toEqual(new Set([2, 12]));
  });

  it('leaves the homes of a colour that nobody plays on the first flight', () => {
    const s = skyfolk.create(['a', 'b', 'c', 'd', 'e'], 'five', { board: 'first' });
    const theirs = homesOf(s, NOBODY, false);
    expect(theirs).toHaveLength(2);
    expect(Object.keys(s.homes)).toHaveLength(12);
    expect(Object.keys(s.bridges)).toHaveLength(10);
    expect(Object.values(s.hands).map(total)).toEqual([3, 3, 3, 3, 3]);
    // They get nothing, and nobody can take anything from them.
    for (const hex of s.board.gardens.keys())
      expect(neighbours(s, hex)).not.toContain(NOBODY);
    const six = skyfolk.create(['a', 'b', 'c', 'd', 'e', 'f'], 'six', { board: 'first' });
    expect(homesOf(six, NOBODY, false)).toEqual([]);
    expect(Object.keys(six.homes)).toHaveLength(12);
  });

  it('brings no goods to the homes of nobody', () => {
    const s = skyfolk.create(['a', 'b', 'c', 'd', 'e'], 'five', { board: 'first' });
    const [corner = 0] = homesOf(s, NOBODY, false);
    const hex = LARGE.corners[corner]?.hexes.find((at) => s.board.gardens[at]?.number);
    const g = new Game({ count: 5, step: { kind: 'roll' }, rolled: false });
    g.state = { ...g.state, homes: { [corner]: { by: NOBODY, windmill: false } } };
    g.roll('p1', s.board.gardens[hex ?? 0]?.number ?? 0);
    expect(g.state.happened.findLast((h) => h.type === 'harvest')).toMatchObject({
      got: {},
    });
    expect(g.state.hands).toEqual(
      Object.fromEntries(g.state.players.map((p) => [p, none()])),
    );
  });

  it('has a deck of its own size', () => {
    const s = skyfolk.create(['a', 'b', 'c', 'd', 'e', 'f'], 'deck', {});
    expect(s.deck).toHaveLength(boxFor(6).deck.length);
  });
});

it('goes on with a table from before there were pairs', () => {
  const g = new Game({ count: 4, hands: { p1: RICH } });
  const { second: _, ...old } = g.state;
  g.state = old satisfies SkyfolkState;
  expect(g.view('p1').second).toBe(false);
  g.do('p1', { type: 'offer', trade: [-1, 1, 0, 0, 0] }).do('p1', { type: 'end' });
  expect([g.state.turn, g.step.kind]).toEqual(['p2', 'roll']);
});
