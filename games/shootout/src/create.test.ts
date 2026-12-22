import { describe, expect, it } from 'vitest';
import { carryOver } from './carry';
import { characters } from './content/characters';
import { deal } from './content/roles';
import { create } from './create';
import { buildDeck, faceOf, kindOf, takeFromDeck } from './deck';
import { options } from './options';
import { table } from './testing';

const names = ['ana', 'ben', 'cy', 'dana', 'eve', 'fay', 'gus'];

describe('the deck', () => {
  it('has eighty different cards, each with its kind and its corner', () => {
    const deck = buildDeck(false, ['base']);
    expect(new Set(deck).size).toBe(80);
    expect(kindOf('dodge-0')).toBe('dodge');
    expect(faceOf('dodge-7')).toEqual({ value: '10', suit: '♣' });
    for (const card of deck) expect(() => faceOf(card)).not.toThrow();
  });

  it('leaves the trickier cards out of the simple one', () => {
    const kinds = new Set(buildDeck(true, ['base']).map(kindOf));
    expect(buildDeck(true, ['base'])).toHaveLength(69);
    for (const kind of ['duel', 'store', 'ambush', 'jail', 'dynamite'] as const) {
      expect(kinds.has(kind), kind).toBe(false);
    }
  });

  it('knows no card that isn’t in it', () => {
    expect(() => kindOf('joker-0')).toThrow(/joker-0/);
    expect(() => faceOf('saloon-1')).toThrow(/saloon-1/);
  });

  it('shuffles the discard pile in as soon as it runs out', () => {
    const s = create(names.slice(0, 4), 'refill', {});
    s.discard = s.deck.splice(2);
    const left = [...s.discard].sort();
    expect(takeFromDeck(s, 2)).toHaveLength(2);
    expect([...s.deck].sort()).toEqual(left);
    expect(s.deck).not.toEqual(left);
    expect(s.discard).toEqual([]);
  });

  it('goes on drawing from the new deck, and stops when every card is in play', () => {
    const s = create(names.slice(0, 4), 'empty', {});
    s.discard = s.deck.splice(1, 2);
    s.deck = s.deck.slice(0, 1);
    expect(takeFromDeck(s, 5)).toHaveLength(3);
    expect(takeFromDeck(s, 1)).toEqual([]);
  });
});

describe('the deal', () => {
  it.each([4, 5, 6, 7] as const)('is right for %i players', (count) => {
    const s = create(names.slice(0, count), `deal-${count}`, {});
    const people = Object.values(s.people);
    for (const role of ['sheriff', 'deputy', 'outlaw', 'renegade'] as const) {
      expect(people.filter((p) => p.role === role)).toHaveLength(deal[count][role]);
    }
    expect(new Set(people.map((p) => p.character)).size).toBe(count);
    for (const p of people) {
      const extra = p.role === 'sheriff' ? 1 : 0;
      expect(p.lives).toBe(characters[p.character].lives + extra);
      expect(p.maxLives).toBe(p.lives);
      expect(p.hand).toHaveLength(p.lives);
    }
    expect(s.people[s.turn.player]?.role).toBe('sheriff');
    const all = [...s.deck, ...people.flatMap((p) => p.hand)];
    expect(new Set(all).size).toBe(80);
    expect(all).toHaveLength(80);
  });

  it('is the same for the same seed, and another for another', () => {
    const at = (seed: string) => create(names.slice(0, 5), seed, {});
    expect(at('one')).toEqual(at('one'));
    expect(at('one').deck).not.toEqual(at('two').deck);
  });

  it('refuses a table it has no roles for', () => {
    expect(() => create(names.slice(0, 2), 'few', {})).toThrow(/2 players/);
  });
});

describe('what one game passes on to the next', () => {
  const five = names.slice(0, 5);
  const seeds = Array.from({ length: 30 }, (_, i) => `next-${i}`);
  const sheriffOf = (s: ReturnType<typeof create>) =>
    s.players.find((id) => s.people[id]?.role === 'sheriff');

  it('is nothing, unless the host wants it', () => {
    const carried = carryOver(create(five, 'first', {}), null);
    expect(create(five, 'second', {}, carried)).toEqual(create(five, 'second', {}));
  });

  it('lets survivors keep their character, and gives everyone else a new one', () => {
    const last = table({
      ana: { character: 'two-flips' },
      ben: { character: 'last-card', out: true },
      cy: { character: 'heal' },
      dana: { character: 'best-of-three', out: true },
    });
    const carried = carryOver(last, null);
    for (const seed of seeds) {
      // Ben stays, Cy left, and Eve is new.
      const { people } = create(
        ['eve', 'dana', 'ana', 'ben'],
        seed,
        { keep: true },
        carried,
      );
      expect(people.ana?.character).toBe('two-flips');
      expect(people.ben?.character).not.toBe('last-card');
      expect(people.dana?.character).not.toBe('best-of-three');
      const cast = Object.values(people).map((p) => p.character);
      expect(new Set(cast).size).toBe(4);
      for (const p of Object.values(people)) {
        const extra = p.role === 'sheriff' ? 1 : 0;
        expect(p.lives).toBe(characters[p.character].lives + extra);
      }
    }
  });

  it('deals a new character to a survivor whose own is no longer in the game', () => {
    const last = carryOver(create(five, 'before', {}), null);
    const gone = { ...last, characters: { ...last.characters, ana: 'retired' } };
    const { people } = create(five, 'after', { keep: true }, gone as typeof last);
    expect(Object.keys(characters)).toContain(people.ana?.character);
  });

  it('passes the sheriff around the table, however people are seated', () => {
    for (const seed of seeds) {
      let carried: ReturnType<typeof carryOver> | null = null;
      const been: unknown[] = [];
      for (let game = 0; game < 10; game++) {
        const turned = game % 2 === 0 ? five : [...five].reverse();
        const s = create(turned, `${seed}-${game}`, { around: true }, carried);
        expect(s.turn.player).toBe(sheriffOf(s));
        been.push(sheriffOf(s));
        carried = carryOver(s, carried);
      }
      expect(new Set(been.slice(0, 5)).size).toBe(5);
      // Then around again, in the same order.
      expect(been.slice(5)).toEqual(been.slice(0, 5));
    }
  });

  it('gives a newcomer one turn as the sheriff, and no more than that', () => {
    let carried = carryOver(create(five, 'a', { around: true }), null);
    for (const seed of ['b', 'c', 'd', 'e']) {
      carried = carryOver(create(five, seed, { around: true }, carried), carried);
    }
    const six = [...five, 'fay'];
    const s = create(six, 'f', { around: true }, carried);
    expect(sheriffOf(s)).toBe('fay');
    const next = create(six, 'g', { around: true }, carryOver(s, carried));
    expect(sheriffOf(next)).not.toBe('fay');
  });

  it('still deals the other roles by chance', () => {
    const carried = carryOver(create(five, 'roles', { around: true }), null);
    const renegades = seeds.map((seed) => {
      const s = create(five, seed, { around: true }, carried);
      return s.players.find((id) => s.people[id]?.role === 'renegade');
    });
    expect(new Set(renegades).size).toBe(4);
  });
});

describe('the options', () => {
  it('say what the simple deck leaves out, by the names on the cards', () => {
    const simple = options.find(({ key }) => key === 'simple');
    expect(simple?.hint).toBe(
      'Leaves out General Store, Ambush, Duel, Jail and Dynamite.',
    );
  });
});
