import { describe, expect, it } from 'vitest';

import { lengthOfAll } from './pace';
import { mutiny } from './rules';
import { Game } from './testing';
import { CHARACTERS } from './types';

const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

describe('the start', () => {
  it.each([2, 3, 4, 5, 6])('deals two of three of each to %i players', (n) => {
    const s = mutiny.create(people(n), 'deal', {});
    const all = [...s.deck, ...people(n).flatMap((p) => s.hands[p]?.map((c) => c.who))];
    for (const who of CHARACTERS) expect(all.filter((c) => c === who)).toHaveLength(3);
    for (const p of people(n)) expect(s.hands[p]).toHaveLength(2);
    expect(s.deck).toHaveLength(15 - 2 * n);
  });

  it('gives everyone two cells, but one to the first of two players', () => {
    const three = mutiny.create(people(3), 'cells', {});
    expect(three.cells).toEqual({ p1: 2, p2: 2, p3: 2 });
    const two = mutiny.create(people(2), 'cells', {}, { winner: 'p2' });
    expect(two.cells).toEqual({ p1: 2, p2: 1 });
  });

  it('lets the last winner begin, and anyone where there is none', () => {
    expect(mutiny.create(people(4), 'a', {}, { winner: 'p3' }).turn).toBe('p3');
    const firsts = Array.from({ length: 40 }, (_, i) => {
      // The winner may have left the table.
      return mutiny.create(people(4), `s${i}`, {}, { winner: 'gone' }).turn;
    });
    expect(new Set(firsts)).toEqual(new Set(people(4)));
  });
});

describe('what anyone can do', () => {
  it('is to take one cell, which nobody is asked about', () => {
    const g = new Game({ hands: ['q s', 'm v', 'e e'] });
    g.do('p1', { type: 'act', act: 'income' });
    expect(g.state.cells.p1).toBe(3);
    expect(g.asking).toBe('act p2');
  });

  it('is to take two cells, if nobody stops it', () => {
    const g = new Game({ hands: ['e s', 'm v', 'e e'] });
    g.do('p1', { type: 'act', act: 'supply' });
    // It claims nobody, so there is nothing to challenge.
    expect(g.asking).toBe('block p2 p3');
    g.pass();
    expect(g.state.cells.p1).toBe(4);
    expect(g.asking).toBe('act p2');
  });

  it('is to send someone’s crew out of the airlock for seven', () => {
    const g = new Game({ hands: ['e s', 'm v', 'e e'], cells: [7] });
    g.do('p1', { type: 'act', act: 'airlock', at: 'p2' });
    expect(g.state.cells.p1).toBe(0);
    expect(g.asking).toBe('lose p2');
    g.do('p2', { type: 'lose', card: 1 });
    expect(g.hand('p2')).toBe('m -v');
    expect(g.asking).toBe('act p2');
  });

  it('is nothing but the airlock with ten cells', () => {
    const g = new Game({ hands: ['e s', 'm v', 'e e'], cells: [10] });
    expect(g.try('p1', { type: 'act', act: 'income' }).ok).toBe(false);
    expect(mutiny.legalIntents(g.state, 'p1')).toEqual([
      { type: 'act', step: g.state.asked, act: 'airlock', at: 'p2' },
      { type: 'act', step: g.state.asked, act: 'airlock', at: 'p3' },
    ]);
  });

  it('is only what they can pay, and only to someone still in the game', () => {
    const g = new Game({ hands: ['e s', '-m -v', 'e e'], cells: [6, 0, 2] });
    expect(g.try('p1', { type: 'act', act: 'airlock', at: 'p3' }).ok).toBe(false);
    expect(g.try('p1', { type: 'act', act: 'sabotage', at: 'p2' }).ok).toBe(false);
    expect(g.try('p1', { type: 'act', act: 'sabotage', at: 'p1' }).ok).toBe(false);
    expect(g.try('p1', { type: 'act', act: 'sabotage' }).ok).toBe(false);
    expect(g.try('p1', { type: 'act', act: 'income', at: 'p3' }).ok).toBe(false);
    expect(g.try('p1', { type: 'act', act: 'sabotage', at: 'p3' }).ok).toBe(true);
  });
});

describe('a claim that nobody challenges', () => {
  it('brings the quartermaster three cells, true or not', () => {
    const g = new Game({ hands: ['e s', 'm v', 'e e'] });
    g.do('p1', { type: 'act', act: 'tax' });
    expect(g.asking).toBe('claim p2 p3');
    g.pass('p3');
    expect(g.asking).toBe('claim p2');
    g.pass('p2');
    expect(g.state.cells.p1).toBe(5);
    expect(g.hand('p1')).toBe('e s');
  });

  it('takes two cells from someone, or one if that is all they have', () => {
    for (const [had, taken] of [
      [5, 2],
      [1, 1],
    ] as const) {
      const g = new Game({ hands: ['m s', 'q v', 'e e'], cells: [2, had] });
      g.do('p1', { type: 'act', act: 'steal', at: 'p2' }).pass().pass();
      expect(g.state.cells).toMatchObject({ p1: 2 + taken, p2: had - taken });
    }
  });

  it('can’t be a theft from someone with nothing, as a turn may not be passed', () => {
    const g = new Game({ hands: ['m s', 'q v', 'e e'], cells: [2, 0, 1] });
    expect(g.try('p1', { type: 'act', act: 'steal', at: 'p2' }).ok).toBe(false);
    expect(g.try('p1', { type: 'act', act: 'steal', at: 'p3' }).ok).toBe(true);
  });

  it('costs someone a crew member of their choice, for three cells', () => {
    const g = new Game({ hands: ['s m', 'q v', 'e e'], cells: [3] });
    g.do('p1', { type: 'act', act: 'sabotage', at: 'p2' });
    expect(g.state.cells.p1).toBe(0);
    g.pass();
    expect(g.asking).toBe('block p2');
    g.pass();
    expect(g.asking).toBe('lose p2');
    g.do('p2', { type: 'lose', card: 0 });
    expect(g.hand('p2')).toBe('-q v');
    expect(g.last).toEqual({
      type: 'lost',
      of: 'p2',
      who: 'quartermaster',
      why: 'sabotage',
    });
  });

  it('swaps crew: two are drawn, any two go back', () => {
    const g = new Game({ hands: ['v m', 'q q', 'e e'] });
    g.do('p1', { type: 'act', act: 'exchange' }).pass();
    if (g.state.step.kind !== 'exchange') throw new Error('they exchange');
    const [first] = g.state.step.drawn;
    expect(g.state.step.drawn).toHaveLength(2);
    expect(g.state.deck).toHaveLength(7);
    g.do('p1', { type: 'keep', cards: [1, 2] });
    expect(g.state.hands.p1?.map((c) => c.who)).toEqual(['smuggler', first]);
    expect(g.state.deck).toHaveLength(9);
    expect(g.asking).toBe('act p2');
  });

  it('draws two also with one crew member left, and keeps one', () => {
    const g = new Game({ hands: ['-v m', 'q q', 'e e'] });
    g.do('p1', { type: 'act', act: 'exchange' }).pass();
    expect(g.try('p1', { type: 'keep', cards: [0, 1] }).ok).toBe(false);
    expect(g.try('p1', { type: 'keep', cards: [3] }).ok).toBe(false);
    g.do('p1', { type: 'keep', cards: [0] });
    expect(g.hand('p1')).toBe('-v m');
    expect(g.state.deck).toHaveLength(9);
  });

  it('keeps two different cards', () => {
    const g = new Game({ hands: ['v m', 'q q', 'e e'] });
    g.do('p1', { type: 'act', act: 'exchange' }).pass();
    expect(g.try('p1', { type: 'keep', cards: [1, 1] }).ok).toBe(false);
  });
});

describe('a challenge', () => {
  it('of a bluff costs the bluffer a crew member, and nothing happens', () => {
    const g = new Game({ hands: ['e s', 'm v', 'e e'] });
    g.do('p1', { type: 'act', act: 'tax' }).do('p3', { type: 'challenge', of: 'p1' });
    // The others are no longer asked: one challenger is enough.
    expect(g.asking).toBe('prove p1');
    expect(g.try('p1', { type: 'show', yes: true }).ok).toBe(false);
    g.do('p1', { type: 'show', yes: false });
    expect(g.asking).toBe('lose p1');
    g.do('p1', { type: 'lose', card: 0 });
    expect(g.hand('p1')).toBe('-e s');
    expect(g.state.cells.p1).toBe(2);
    expect(g.asking).toBe('act p2');
  });

  it('of the truth costs the challenger one, and the claim goes on', () => {
    const g = new Game({ hands: ['q s', 'm v', 'e e'] });
    g.do('p1', { type: 'act', act: 'tax' }).do('p3', { type: 'challenge', of: 'p1' });
    g.do('p1', { type: 'show', yes: true });
    expect(g.asking).toBe('lose p3');
    g.do('p3', { type: 'lose', card: 1 });
    expect(g.hand('p3')).toBe('e -e');
    expect(g.state.cells.p1).toBe(5);
  });

  it('that shows a card swaps it for one from the deck, at random', () => {
    const drawn = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const g = new Game({ hands: ['q s', 'm v', 'e e'] });
      g.state = { ...g.state, seed: `swap-${i}` };
      g.do('p1', { type: 'act', act: 'tax' }).do('p3', { type: 'challenge', of: 'p1' });
      g.do('p1', { type: 'show', yes: true });
      expect(g.state.deck).toHaveLength(9);
      drawn.add(g.hand('p1'));
    }
    // It may be the very same one again.
    expect(drawn).toEqual(new Set(['q s', 's s', 'm s', 'v s', 'e s']));
  });

  it('may be lost on purpose, and nobody is told that the card was there', () => {
    const g = new Game({ hands: ['q s', 'm v', 'e e'] });
    g.do('p1', { type: 'act', act: 'tax' }).do('p3', { type: 'challenge', of: 'p1' });
    g.do('p1', { type: 'show', yes: false });
    expect(g.last).toEqual({
      type: 'proof',
      of: 'p1',
      who: 'quartermaster',
      shown: false,
    });
    g.do('p1', { type: 'lose', card: 1 });
    expect(g.hand('p1')).toBe('q -s');
    expect(g.state.cells.p1).toBe(2);
  });

  it('can’t come from the one who claims, or from someone who let it pass', () => {
    const g = new Game({ hands: ['q s', 'm v', 'e e'] });
    g.do('p1', { type: 'act', act: 'tax' }).pass('p2');
    expect(g.try('p1', { type: 'challenge', of: 'p1' }).ok).toBe(false);
    expect(g.try('p2', { type: 'challenge', of: 'p1' }).ok).toBe(false);
    expect(g.try('p3', { type: 'challenge', of: 'p2' }).ok).toBe(false);
  });

  it('gives the cells back when it uncovers a false saboteur', () => {
    const g = new Game({ hands: ['q m', 'm v', 'e e'], cells: [3] });
    g.do('p1', { type: 'act', act: 'sabotage', at: 'p2' });
    g.do('p3', { type: 'challenge', of: 'p1' }).do('p1', { type: 'show', yes: false });
    expect(g.last).toEqual({ type: 'refund', to: 'p1', cells: 3 });
    expect(g.state.cells.p1).toBe(3);
    g.do('p1', { type: 'lose', card: 0 });
    expect(g.hand('p2')).toBe('m v');
  });

  it('can be lost by the one who is hit, who may then still stop it', () => {
    const g = new Game({ hands: ['s m', 'e v', 'e q'], cells: [3] });
    g.do('p1', { type: 'act', act: 'sabotage', at: 'p2' });
    g.do('p2', { type: 'challenge', of: 'p1' }).do('p1', { type: 'show', yes: true });
    g.do('p2', { type: 'lose', card: 1 });
    expect(g.asking).toBe('block p2');
    g.do('p2', { type: 'block', who: 'engineer' }).pass();
    expect(g.hand('p2')).toBe('e -v');
    // Stopped, not challenged: the cells are spent.
    expect(g.state.cells.p1).toBe(0);
  });

  it('can cost the one who is hit both crew members in one turn', () => {
    const g = new Game({ hands: ['s m', 'q v', 'e q'], cells: [3, 4] });
    g.do('p1', { type: 'act', act: 'sabotage', at: 'p2' });
    g.do('p2', { type: 'challenge', of: 'p1' }).do('p1', { type: 'show', yes: true });
    g.do('p2', { type: 'lose', card: 0 }).pass('p2');
    // Nothing to choose with one left.
    expect(g.hand('p2')).toBe('-q -v');
    expect(g.state.cells.p2).toBe(0);
    expect(g.last).toEqual({ type: 'out', who: 'p2', cells: 4 });
    expect(g.asking).toBe('act p3');
  });

  it('that puts the one who is hit out of the game still spends the cells', () => {
    const g = new Game({ hands: ['s m', '-q v', 'e q'], cells: [3, 2] });
    g.do('p1', { type: 'act', act: 'sabotage', at: 'p2' });
    g.do('p2', { type: 'challenge', of: 'p1' }).do('p1', { type: 'show', yes: true });
    expect(g.state.cells).toMatchObject({ p1: 0, p2: 0 });
    expect(g.asking).toBe('act p3');
  });

  it('that puts out someone who is stolen from leaves nothing to take', () => {
    const g = new Game({ hands: ['m s', '-q v', 'e q'], cells: [3, 2] });
    g.do('p1', { type: 'act', act: 'steal', at: 'p2' });
    g.do('p2', { type: 'challenge', of: 'p1' }).do('p1', { type: 'show', yes: true });
    expect(g.state.cells).toMatchObject({ p1: 3, p2: 0 });
    expect(g.asking).toBe('act p3');
  });
});

describe('stopping something', () => {
  it('is up to the one who is hit alone', () => {
    const g = new Game({ hands: ['m s', 'q v', 'v q'] });
    g.do('p1', { type: 'act', act: 'steal', at: 'p2' }).pass();
    expect(g.asking).toBe('block p2');
    expect(g.try('p3', { type: 'block', who: 'envoy' }).ok).toBe(false);
  });

  it('takes one of the characters who can', () => {
    for (const who of ['smuggler', 'envoy'] as const) {
      const g = new Game({ hands: ['m s', 'q q', 'v e'] });
      g.do('p1', { type: 'act', act: 'steal', at: 'p2' }).pass();
      expect(g.try('p2', { type: 'block', who: 'engineer' }).ok).toBe(false);
      g.do('p2', { type: 'block', who });
      expect(g.asking).toBe('doubt p1 p3');
      g.pass();
      expect(g.state.cells).toMatchObject({ p1: 2, p2: 2 });
      expect(g.last).toEqual({ type: 'blocked', act: 'steal', by: 'p1', at: 'p2' });
      expect(g.asking).toBe('act p2');
    }
  });

  it('fails when it was a bluff and someone says so, and the action goes on', () => {
    const g = new Game({ hands: ['s m', 'q v', 'e q'], cells: [3, 2] });
    g.do('p1', { type: 'act', act: 'sabotage', at: 'p2' }).pass();
    g.do('p2', { type: 'block', who: 'engineer' });
    g.do('p3', { type: 'challenge', of: 'p2' }).do('p2', { type: 'show', yes: false });
    g.do('p2', { type: 'lose', card: 0 });
    // One for the bluff, one for the sabotage.
    expect(g.hand('p2')).toBe('-q -v');
    expect(g.state.cells.p1).toBe(0);
  });

  it('stands when it was true, and costs the challenger', () => {
    const g = new Game({ hands: ['m s', 'v q', 'e q'] });
    g.do('p1', { type: 'act', act: 'steal', at: 'p2' }).pass();
    g.do('p2', { type: 'block', who: 'envoy' });
    g.do('p1', { type: 'challenge', of: 'p2' }).do('p2', { type: 'show', yes: true });
    g.do('p1', { type: 'lose', card: 0 });
    expect(g.hand('p1')).toBe('-m s');
    expect(g.state.cells).toMatchObject({ p1: 2, p2: 2 });
    expect(g.last?.type).toBe('blocked');
  });
});

describe('several who stop the same supply drop', () => {
  const both = () => {
    const g = new Game({ hands: ['e s', 'm v', 'q e', 'v s'] });
    return g
      .do('p1', { type: 'act', act: 'supply' })
      .do('p2', { type: 'block', who: 'quartermaster' });
  };

  it('all say so before anyone is challenged', () => {
    const g = both();
    expect(g.asking).toBe('block p3 p4');
    expect(g.try('p1', { type: 'challenge', of: 'p2' }).ok).toBe(false);
    g.do('p3', { type: 'block', who: 'quartermaster' }).pass('p4');
    expect(g.asking).toBe('doubt p1 p2 p3 p4');
  });

  it('each have to be uncovered before it arrives', () => {
    const g = both().do('p3', { type: 'block', who: 'quartermaster' }).pass('p4');
    g.do('p1', { type: 'challenge', of: 'p2' }).do('p2', { type: 'show', yes: false });
    g.do('p2', { type: 'lose', card: 0 });
    // The other still stands, and can still be challenged.
    expect(g.asking).toBe('doubt p1 p2 p4');
    g.pass();
    expect(g.state.cells.p1).toBe(2);
    expect(g.last?.type).toBe('blocked');
  });

  it('let it arrive once all of them were bluffing', () => {
    const g = new Game({ hands: ['e s', 'm v', 'e e', 'v s'] });
    g.do('p1', { type: 'act', act: 'supply' })
      .do('p2', { type: 'block', who: 'quartermaster' })
      .do('p3', { type: 'block', who: 'quartermaster' })
      .pass('p4');
    g.do('p1', { type: 'challenge', of: 'p2' }).do('p2', { type: 'show', yes: false });
    g.do('p2', { type: 'lose', card: 0 });
    g.do('p4', { type: 'challenge', of: 'p3' }).do('p3', { type: 'show', yes: false });
    g.do('p3', { type: 'lose', card: 0 });
    expect(g.state.cells.p1).toBe(4);
  });

  it('may be challenged by each other, but not by themselves', () => {
    const g = both().do('p3', { type: 'block', who: 'quartermaster' }).pass('p4');
    expect(g.try('p3', { type: 'challenge', of: 'p3' }).ok).toBe(false);
    g.do('p2', { type: 'challenge', of: 'p3' }).do('p3', { type: 'show', yes: true });
    g.do('p2', { type: 'lose', card: 0 });
    // It is stopped for good, but the other may still be caught.
    expect(g.asking).toBe('doubt p1 p3 p4');
    expect(g.try('p1', { type: 'challenge', of: 'p3' }).ok).toBe(false);
    g.do('p1', { type: 'challenge', of: 'p2' }).do('p2', { type: 'show', yes: false });
    expect(g.hand('p2')).toBe('-m -v');
    expect(g.state.cells.p1).toBe(2);
  });

  it('come too late once the only one was challenged', () => {
    const g = both().pass('p3', 'p4');
    g.do('p1', { type: 'challenge', of: 'p2' }).do('p2', { type: 'show', yes: false });
    expect(g.try('p3', { type: 'block', who: 'quartermaster' }).ok).toBe(false);
    g.do('p2', { type: 'lose', card: 0 });
    expect(g.state.cells.p1).toBe(4);
  });

  it('no longer count once they are out of the game', () => {
    const g = new Game({ hands: ['e s', '-m v', 'q e'] });
    g.do('p1', { type: 'act', act: 'supply' })
      .do('p2', { type: 'block', who: 'quartermaster' })
      .do('p3', { type: 'block', who: 'quartermaster' });
    g.do('p2', { type: 'challenge', of: 'p3' }).do('p3', { type: 'show', yes: true });
    expect(g.last?.type).toBe('blocked');
    expect(g.asking).toBe('act p3');
  });
});

describe('someone who is out', () => {
  it('is asked nothing more, also about what they began themselves', () => {
    const g = new Game({ hands: ['e -s', 'q v', 'm e', 'v s'] });
    g.do('p1', { type: 'act', act: 'supply' })
      .do('p2', { type: 'block', who: 'quartermaster' })
      .do('p3', { type: 'block', who: 'quartermaster' })
      .pass('p4');
    g.do('p1', { type: 'challenge', of: 'p2' }).do('p2', { type: 'show', yes: true });
    expect(g.asking).toBe('doubt p2 p4');
    expect(g.try('p1', { type: 'challenge', of: 'p3' }).ok).toBe(false);
  });
});

describe('the end', () => {
  it('comes when one player is left, and they begin the next game', () => {
    const g = new Game({ hands: ['e s', '-m v', '-q -e'], cells: [7, 3, 0] });
    expect(mutiny.result(g.state)).toBeNull();
    g.do('p1', { type: 'act', act: 'airlock', at: 'p2' });
    expect(mutiny.result(g.state)).toEqual({ winners: ['p1'] });
    expect(mutiny.activePlayers(g.state)).toEqual([]);
    expect(g.last).toEqual({ type: 'won', by: 'p1' });
    expect(mutiny.carryOver?.(g.state, null)).toEqual({ winner: 'p1' });
    expect(g.try('p1', { type: 'act', act: 'income' }).ok).toBe(false);
  });

  it('can come in the middle of a turn, and nobody is asked anything more', () => {
    const g = new Game({ hands: ['q s', '-m v'] });
    g.do('p1', { type: 'act', act: 'tax' }).do('p2', { type: 'challenge', of: 'p1' });
    g.do('p1', { type: 'show', yes: true });
    expect(g.state.step.kind).toBe('over');
    expect(g.state.cells.p1).toBe(2);
  });

  it('skips those who are out in the turn order', () => {
    const g = new Game({ hands: ['e s', '-m -v', '-q -e', 's s'] });
    g.do('p1', { type: 'act', act: 'income' });
    expect(g.asking).toBe('act p4');
    g.do('p4', { type: 'act', act: 'income' });
    expect(g.asking).toBe('act p1');
  });
});

describe('two players who choose their first crew member', () => {
  const chosen = () => {
    const s = mutiny.create(people(2), 'pick', { pick: true }, { winner: 'p1' });
    return { s, step: s.asked };
  };

  it('each take one of five, and are dealt one of five others', () => {
    const { s, step } = chosen();
    expect(mutiny.activePlayers(s)).toEqual(['p1', 'p2']);
    const first = mutiny.apply(s, 'p2', { type: 'pick', step, who: 'envoy' });
    if (!first.ok) throw new Error(first.error.message);
    expect(mutiny.activePlayers(first.state)).toEqual(['p1']);
    expect(mutiny.apply(first.state, 'p2', { type: 'pick', step, who: 'envoy' }).ok).toBe(
      false,
    );
    const second = mutiny.apply(first.state, 'p1', { type: 'pick', step, who: 'envoy' });
    if (!second.ok) throw new Error(second.error.message);
    const { hands, deck, cells, turn } = second.state;
    const dealt = [hands.p1, hands.p2].flatMap((hand) => {
      const held = hand?.map((card) => card.who) ?? [];
      expect(held).toHaveLength(2);
      return held.toSpliced(held.indexOf('envoy'), 1);
    });
    dealt.push(...deck);
    expect([...dealt].sort()).toEqual([...CHARACTERS].sort());
    expect([turn, cells.p1, cells.p2]).toEqual(['p1', 1, 2]);
  });

  it('have it in either place, so nobody can tell which card was dealt', () => {
    const places = Array.from({ length: 40 }, (_, i) => {
      let s = mutiny.create(people(2), `place-${i}`, { pick: true });
      // Whoever is dealt two of the same tells nothing.
      const dealt = s.hands.p1?.[0]?.who;
      const who = dealt === 'envoy' ? 'engineer' : 'envoy';
      for (const p of people(2)) {
        const next = mutiny.apply(s, p, { type: 'pick', step: 0, who });
        if (!next.ok) throw new Error(next.error.message);
        s = next.state;
      }
      return s.hands.p1?.findIndex((card) => card.who === who);
    });
    expect(new Set(places)).toEqual(new Set([0, 1]));
  });

  it('is only for two', () => {
    const s = mutiny.create(people(3), 'pick', { pick: true });
    expect(s.step.kind).toBe('act');
  });
});

describe('an answer', () => {
  it('counts only for the question it was given to', () => {
    const g = new Game({ hands: ['m s', 'q v', 'v q'] });
    g.do('p1', { type: 'act', act: 'steal', at: 'p2' });
    const late = { type: 'pass', step: g.state.asked } as const;
    g.pass();
    expect(g.asking).toBe('block p2');
    expect(mutiny.apply(g.state, 'p2', late)).toMatchObject({
      ok: false,
      error: { code: 'late' },
    });
  });

  it('keeps one clock while others are still asked, and a new one for each question', () => {
    const g = new Game({ hands: ['m s', 'q v', 'v q'] });
    const keys = [mutiny.turnKey(g.state)];
    g.do('p1', { type: 'act', act: 'steal', at: 'p2' });
    keys.push(mutiny.turnKey(g.state));
    g.pass('p2');
    expect(mutiny.turnKey(g.state)).toBe(keys.at(-1));
    g.pass('p3');
    keys.push(mutiny.turnKey(g.state));
    expect(new Set(keys).size).toBe(3);
  });

  it('has less time than a turn, but what the table is shown first comes on top', () => {
    const g = new Game({ hands: ['m s', 'q v', 'v q'] });
    const seconds = () => mutiny.stepSeconds?.(g.state, 60);
    expect(seconds()).toBe(60);
    g.do('p1', { type: 'act', act: 'steal', at: 'p2' });
    const asked = seconds() ?? 0;
    expect(asked).toBeGreaterThanOrEqual(20);
    expect(asked).toBeLessThan(30);
    expect(mutiny.stepSeconds?.(g.state, 30)).toBe(asked);
  });

  it('never has less time because someone else was quicker', () => {
    const g = new Game({ hands: ['e s', 'm v', 'q e', 'v s'] });
    const seconds = () => mutiny.stepSeconds?.(g.state, 60) ?? 0;
    g.do('p1', { type: 'act', act: 'supply' });
    let least = seconds();
    for (const [p, answer] of [
      ['p2', { type: 'block', who: 'quartermaster' }],
      ['p3', { type: 'pass' }],
    ] as const) {
      g.do(p, answer);
      expect(seconds()).toBeGreaterThanOrEqual(least);
      least = seconds();
    }
    g.do('p4', { type: 'block', who: 'quartermaster' });
    const asked = seconds();
    g.pass('p3');
    expect(seconds()).toBe(asked);
  });
});

describe('for someone who is away', () => {
  it('a move comes only once what led up to it was shown', () => {
    const g = new Game({ hands: ['q s', 'e v', 'v q'], cells: [7] });
    const calm = mutiny.standInPace?.(g.state) ?? 0;
    g.do('p1', { type: 'act', act: 'airlock', at: 'p2' });
    g.do('p2', { type: 'lose', card: 0 });
    const { happened, before } = g.state;
    const shown = lengthOfAll(happened.slice(before));
    expect(shown).toBeGreaterThan(4_000);
    expect(mutiny.standInPace?.(g.state)).toBe(shown + calm);
  });

  it('nothing is claimed, challenged or stopped', () => {
    const g = new Game({ hands: ['q s', 'e v', 'v q'], cells: [3] });
    expect(mutiny.autoMove?.(g.state, 'p1')).toMatchObject({ act: 'income' });
    g.do('p1', { type: 'act', act: 'sabotage', at: 'p2' });
    expect(mutiny.autoMove?.(g.state, 'p2').type).toBe('pass');
    g.pass();
    expect(mutiny.autoMove?.(g.state, 'p2').type).toBe('pass');
  });

  it('a card that was asked for is shown, if it is there', () => {
    for (const [hand, yes] of [
      ['q s', true],
      ['e s', false],
    ] as const) {
      const g = new Game({ hands: [hand, 'e v', 'v q'] });
      g.do('p1', { type: 'act', act: 'tax' }).do('p2', { type: 'challenge', of: 'p1' });
      expect(mutiny.autoMove?.(g.state, 'p1')).toMatchObject({ type: 'show', yes });
    }
  });

  it('the airlock is used when it must be, and their own crew is kept', () => {
    const g = new Game({ hands: ['v s', 'e v', 'v q'], cells: [10] });
    expect(mutiny.autoMove?.(g.state, 'p1')).toMatchObject({ act: 'airlock' });
    g.state = { ...g.state, cells: { ...g.state.cells, p1: 2 } };
    g.do('p1', { type: 'act', act: 'exchange' }).pass();
    expect(mutiny.autoMove?.(g.state, 'p1')).toMatchObject({ cards: [0, 1] });
  });
});
