import { describe, expect, it } from 'vitest';

import { characters } from './content/characters';
import { deal } from './content/roles';
import { create } from './create';
import { buildDeck, faceOf, kindOf, takeFromDeck } from './deck';

const names = ['ana', 'ben', 'cy', 'dana', 'eve', 'fay', 'gus'];

describe('the deck', () => {
  it('has eighty different cards, each with its kind and its corner', () => {
    const deck = buildDeck(false);
    expect(new Set(deck).size).toBe(80);
    expect(kindOf('dodge-0')).toBe('dodge');
    expect(faceOf('dodge-7')).toEqual({ value: '10', suit: '♣' });
    for (const card of deck) expect(() => faceOf(card)).not.toThrow();
  });

  it('leaves the trickier cards out of the simple one', () => {
    const kinds = new Set(buildDeck(true).map(kindOf));
    expect(buildDeck(true)).toHaveLength(69);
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
    expect(() => create(names.slice(0, 3), 'few', {})).toThrow(/3 players/);
  });
});
