import { describe, expect, it } from 'vitest';

import { capital, says, told } from '../content/words';
import { SMALL } from '../land';
import { skyfolk } from '../rules';
import { Game } from '../testing';
import {
  afterFor,
  canSail,
  choiceOf,
  isAsked,
  lineFor,
  missing,
  otherLink,
  placeName,
  tipFor,
  whyNot,
} from './turns';

const NAMES: Record<string, string> = { p1: 'you', p2: 'Ben', p3: 'Cy' };
const nameOf = (id: string) => NAMES[id] ?? id;
/** The New shores, where everyone placed their first cottages by the coast, and airships. */
function begun() {
  let s = skyfolk.create(['p1', 'p2', 'p3', 'p4'], 'begun', {
    map: 'shores',
    board: 'first',
  });
  while (s.turns === 0) {
    const [player = ''] = skyfolk.activePlayers(s);
    const after = skyfolk.legalIntents(s, player).flatMap((intent) => {
      const next = skyfolk.apply(s, player, intent);
      return next.ok ? [next.state] : [];
    });
    const flies = (next: typeof s) =>
      Object.keys(next.airships ?? {}).length > Object.keys(s.airships ?? {}).length ||
      skyfolk
        .legalIntents(next, player)
        .some((intent) => intent.type === 'place' && intent.airship === true);
    const next = after.find(flies) ?? after[0];
    if (next === undefined) throw new Error('nothing can be done');
    s = next;
  }
  return s;
}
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
      const { title, text } = tipFor(view, { what: 'cottage' }, at, nameOf);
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
    expect(tipFor(game.view('p1'), { what: 'storm' }, hex, nameOf).text).toBe(
      'Stops goods for Ben',
    );
    expect(placeName(game.view('p1'), { what: 'storm' }, hex, nameOf)).toMatch(
      /^Send the storm to/,
    );
  });

  it('says how long a bridge makes your route', () => {
    const view = new Game({
      cottages: { p1: [CORNER] },
      hands: { p1: [5, 5, 5, 5, 5] },
    }).view('p1');
    expect(tipFor(view, { what: 'bridge' }, EDGE, nameOf).text).toBe(
      'Your longest route: 0 → 1',
    );
  });
});

describe('on the open sky', () => {
  const RICH = { p1: [5, 5, 5, 5, 5] as [number, number, number, number, number] };
  const start = begun();
  /** The first cottages of a game stand, and p1 has all there is to build with. */
  const game = (given: ConstructorParameters<typeof Game>[0] = {}) => {
    const made = new Game({ count: 4, hands: RICH, ...given });
    const { step, hands } = made.state;
    made.state = { ...start, turn: 'p1', turns: 9, rolled: true, step, hands };
    return made;
  };
  const at = (view: ReturnType<Game['view']>, tool: 'sail' | 'airship') =>
    choiceOf(view, tool)?.places ?? [];

  it('asks for the storm or the raider first, and then where to', () => {
    const view = game({ step: { kind: 'storm' } }).view('p1');
    expect(lineFor(view, nameOf)).toBe(says.either);
    expect(choiceOf(view, null)).toBeNull();
    const kinds = (tool: 'storm' | 'raider') =>
      new Set(choiceOf(view, tool)?.places.map((hex) => view.board.gardens[hex]?.kind));
    expect(kinds('storm').has('sky')).toBe(false);
    expect(kinds('raider')).toEqual(new Set(['sky']));
    expect(choiceOf(view, 'raider')?.places).not.toContain(view.raider);
  });

  it('picks an airship first, and then where it flies', () => {
    const made = game();
    const [from = -1] = at(made.view('p1'), 'airship');
    made.do('p1', { type: 'build', what: 'airship', at: from });
    // Not in the turn it was built.
    expect(at(made.view('p1'), 'sail')).not.toContain(from);
    made.state = { ...made.state, fleet: { built: [], moved: false } };
    const view = made.view('p1');
    expect(canSail(view)).toBe(true);
    expect(choiceOf(view, 'sail')).toMatchObject({ what: 'airship', picks: true });
    expect(at(view, 'sail')).toContain(from);
    const flight = choiceOf(view, 'sail', from);
    expect(flight?.from).toBe(from);
    const [to = -1] = flight?.places ?? [];
    expect(tipFor(view, { what: 'airship', from }, to, nameOf).text).toMatch(
      /^Your longest route/,
    );
    made.do('p1', { type: 'sail', from, to });
    expect(canSail(made.view('p1'))).toBe(false);
  });

  it('offers the other of the two for a free bridge, where there is one', () => {
    const view = game({ step: { kind: 'bridges', left: 2 } }).view('p1');
    expect(otherLink(view, 'bridge')).toBe('airship');
    expect(choiceOf(view, 'airship')?.what).toBe('airship');
    expect(otherLink(view, 'airship')).toBe('bridge');
    const plain = new Game({
      cottages: { p1: [CORNER] },
      step: { kind: 'bridges', left: 2 },
    });
    expect(otherLink(plain.view('p1'), 'bridge')).toBeNull();
  });

  it('asks everyone at a golden garden who has not chosen yet', () => {
    const made = game({
      step: { kind: 'golden', owes: { p1: 1, p2: 2 }, number: 4, next: { kind: 'act' } },
    });
    expect(isAsked(made.view('p1'))).toBe(true);
    expect(isAsked(made.view('p3'))).toBe(false);
    made.do('p1', { type: 'pick', goods: [1, 0, 0, 0, 0] });
    expect(isAsked(made.view('p1'))).toBe(false);
    expect(isAsked(made.view('p2'))).toBe(true);
    // Whoever has chosen is not waited for, themselves least of all.
    expect(lineFor(made.view('p1'), nameOf)).toBe(says.choose('Ben'));
    expect(lineFor(made.view('p3'), nameOf)).toBe(says.choose('Ben'));
  });

  it('speaks of moving the airship that is picked, not of building', () => {
    const made = game();
    const [from = -1] = at(made.view('p1'), 'airship');
    made.do('p1', { type: 'build', what: 'airship', at: from });
    made.state = { ...made.state, fleet: { built: [], moved: false } };
    const view = made.view('p1');
    const choice = choiceOf(view, 'sail');
    if (choice === null) throw new Error('one can move');
    expect(tipFor(view, choice, from, nameOf).title).toBe('Move this airship');
  });

  it('counts a single point as one', () => {
    const [line] = told({ type: 'shore', by: 'p1', at: 3, points: 1 }, nameOf);
    expect(line?.text).toBe('reached a new shore: 1 point.');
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
