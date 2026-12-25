import { describe, expect, it } from 'vitest';

import { capital, says } from '../content/words';
import { SMALL } from '../land';
import { Game } from '../testing';
import {
  afterFor,
  choiceOf,
  isAsked,
  lineFor,
  missing,
  placeName,
  tipFor,
  whyNot,
} from './turns';

const NAMES: Record<string, string> = { p1: 'you', p2: 'Ben', p3: 'Cy' };
const nameOf = (id: string) => NAMES[id] ?? id;
const CORNER = 20;
const [EDGE = 0] = SMALL.corners[CORNER]?.edges ?? [];

describe('why something can’t be built', () => {
  it('names what is missing, and nothing when all is there', () => {
    const game = new Game({
      cottages: { p1: [CORNER] },
      hands: { p1: [1, 0, 0, 2, 1] },
    });
    const view = game.view('p1');
    expect(missing(view, 'bridge')).toEqual([0, 1, 0, 0, 0]);
    expect(whyNot(view, 'bridge')).toBe('A bridge still needs 1 amber.');
    expect(whyNot(view, 'windmill')).toBe('A windmill still needs 2 skyglass.');
    const rich = new Game({ cottages: { p1: [CORNER] }, hands: { p1: [5, 5, 5, 5, 5] } });
    expect(whyNot(rich.view('p1'), 'bridge')).toBeNull();
    expect(whyNot(rich.view('p1'), 'windmill')).toBeNull();
    expect(whyNot(rich.view('p1'), 'card')).toBeNull();
    // The only cottage has no bridges yet.
    expect(whyNot(rich.view('p1'), 'cottage')).toBe(says.noPlace('cottage'));
  });

  it('says so when the cards are gone, and before the dice are rolled', () => {
    const hands = { p1: [5, 5, 5, 5, 5] as [number, number, number, number, number] };
    expect(whyNot(new Game({ hands, deck: [] }).view('p1'), 'card')).toBe(
      'All 25 cards are gone.',
    );
    const large = new Game({ count: 6, hands, deck: [] });
    expect(whyNot(large.view('p1'), 'card')).toBe('All 34 cards are gone.');
    const early = new Game({ hands, step: { kind: 'roll' }, rolled: false });
    expect(whyNot(early.view('p1'), 'card')).toBe(says.rollFirst);
  });
});

describe('what you choose from', () => {
  const rich = new Game({ cottages: { p1: [CORNER] }, hands: { p1: [5, 5, 5, 5, 5] } });

  it('is nothing until you say what to build, and nothing for anyone else', () => {
    expect(choiceOf(rich.view('p1'), null)).toBeNull();
    expect(choiceOf(rich.view('p2'), 'bridge')).toBeNull();
    expect(choiceOf(rich.view(null), 'bridge')).toBeNull();
    expect(choiceOf(rich.view('p1'), 'bridge')?.places).toContain(EDGE);
    expect(choiceOf(rich.view('p1'), 'windmill')?.places).toEqual([CORNER]);
  });

  it('is every garden but its own for the storm', () => {
    const view = new Game({ step: { kind: 'storm' } }).view('p1');
    const places = choiceOf(view, null)?.places ?? [];
    expect(places).toHaveLength(18);
    expect(places).not.toContain(view.storm);
  });
});

describe('a place', () => {
  it('says how often it pays, and each garden by its number', () => {
    const view = new Game({ step: { kind: 'cottage', placed: 0 }, turns: 0 }).view('p1');
    for (const at of choiceOf(view, null)?.places ?? []) {
      const { title, text } = tipFor(view, 'cottage', at, nameOf);
      const gardens = (SMALL.corners[at]?.hexes ?? []).flatMap((hex) => {
        const { good, number } = view.board.gardens[hex] ?? { good: null, number: null };
        return good === null || number === null ? [] : [{ hex, number }];
      });
      const rolls = [...new Set(gardens.map(({ number }) => number))].reduce(
        (sum, number) => sum + 6 - Math.abs(7 - number),
        0,
      );
      expect(title).toBe(`Pays on ${rolls} of 36 rolls`);
      for (const { number } of gardens) expect(text).toContain(` on ${number}`);
    }
  });

  it('says whose goods the storm would stop', () => {
    const game = new Game({ cottages: { p2: [CORNER] }, step: { kind: 'storm' } });
    const hex = SMALL.corners[CORNER]?.hexes.find((at) => at !== game.state.storm) ?? 0;
    expect(tipFor(game.view('p1'), 'storm', hex, nameOf).text).toBe(
      'Stops goods for Ben',
    );
    expect(placeName(game.view('p1'), 'storm', hex, nameOf)).toMatch(
      /^Send the storm to/,
    );
  });

  it('says how long a bridge makes your route', () => {
    const view = new Game({
      cottages: { p1: [CORNER] },
      hands: { p1: [5, 5, 5, 5, 5] },
    }).view('p1');
    expect(tipFor(view, 'bridge', EDGE, nameOf).text).toBe('Your longest route: 0 → 1');
  });
});

describe('the words on the sign', () => {
  it('ask you, and tell the others whom they wait for', () => {
    const game = new Game({ step: { kind: 'roll' }, rolled: false });
    expect(isAsked(game.view('p1'))).toBe(true);
    expect(lineFor(game.view('p1'), nameOf)).toBe(says.roll);
    const others = (id: string) => (id === 'p1' ? 'Ana' : 'you');
    expect(isAsked(game.view('p2'))).toBe(false);
    expect(lineFor(game.view('p2'), others)).toBe(says.turn('Ana'));
  });

  it('name everyone who still gives goods back', () => {
    const view = new Game({ step: { kind: 'discard', owes: { p2: 4, p3: 5 } } }).view(
      'p1',
    );
    expect(isAsked(view)).toBe(false);
    expect(lineFor(view, nameOf)).toBe('Waiting for Ben and Cy to give goods back.');
  });

  it('say that someone has an idea for a trade', () => {
    const game = new Game({ hands: { p1: [2, 0, 0, 0, 0], p2: [0, 2, 0, 0, 0] } });
    game.do('p2', { type: 'propose', trade: [-1, 1, 0, 0, 0] });
    expect(lineFor(game.view('p1'), nameOf)).toBe(says.offered(capital('Ben')));
    expect(lineFor(game.view('p2'), () => 'Ana')).toBe(says.proposed('Ana'));
  });
});

describe('a pair of turns, in words', () => {
  const CALLED: Record<string, string> = { p1: 'Ana', p4: 'Dina' };
  const seen = (game: Game, id: string | null) => {
    const view = game.view(id);
    const called = (other: string) => (other === id ? 'you' : (CALLED[other] ?? other));
    return [lineFor(view, called), afterFor(view, called)];
  };

  it('says who builds after this turn', () => {
    const game = new Game({ count: 6, step: { kind: 'roll' }, rolled: false });
    expect(seen(game, 'p1')).toEqual([
      'Your turn: roll the dice.',
      'Dina builds after you.',
    ]);
    expect(seen(game, 'p4')).toEqual(['It’s Ana’s turn.', 'You build right after.']);
    expect(seen(game, 'p2')).toEqual(['It’s Ana’s turn.', 'Dina builds right after.']);
    expect(seen(game, null)[1]).toBe('Dina builds right after.');
  });

  it('says what the second may do', () => {
    const game = new Game({ count: 6 }).do('p1', { type: 'end' });
    expect(seen(game, 'p4')).toEqual(['Your turn to build.', says.onlySupply]);
    expect(seen(game, 'p1')).toEqual(['Dina builds.', says.onlySupply]);
  });

  it('says nothing of it at a smaller table, or before the first turn', () => {
    expect(afterFor(new Game({ count: 4 }).view('p1'), nameOf)).toBeNull();
    const early = { count: 6, turns: 0, step: { kind: 'cottage', placed: 0 } } as const;
    expect(afterFor(new Game(early).view('p1'), nameOf)).toBeNull();
  });
});
