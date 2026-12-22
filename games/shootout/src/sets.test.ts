import { describe, expect, it } from 'vitest';

import { cards } from './content/cards';
import { characters } from './content/characters';
import { create } from './create';
import { buildDeck, faceOf, kindOf } from './deck';
import { setsOf } from './options';
import { allCards } from './testing';
import type { CardId } from './types';

const BOTH = ['base', 'cowtown'] as const;

/** Each card as its kind and the corner it shows, in order. */
const corners = (ids: readonly CardId[]) =>
  ids
    .map((id) => {
      const { value, suit } = faceOf(id);
      return `${kindOf(id)} ${value}${suit}`;
    })
    .sort();

/** The copies of base cards that come with Cowtown. */
const COWTOWN_COPIES = {
  barrel: 'A♣',
  dynamite: '10♣',
  mustang: '5♥',
  range3: '6♦',
  range4: '5♠',
  shot: '8♠ 5♣ 6♣ K♣',
  beer: '6♥ 6♠',
  drop: '8♣',
  store: 'A♠',
  ambush: '5♦',
  dodge: '8♦',
  steal: 'J♥',
};

describe('the sets', () => {
  it('are the base game alone, unless Cowtown is chosen', () => {
    expect(setsOf({})).toEqual(['base']);
    expect(setsOf({ cowtown: true })).toEqual(BOTH);
  });

  it('leave the base deck as it is', () => {
    const base = buildDeck(false, ['base']);
    expect(base).toHaveLength(80);
    for (const id of base) {
      expect(Number(id.slice(id.lastIndexOf('-') + 1))).toBeLessThan(
        cards[kindOf(id)].copies.length,
      );
    }
  });

  it('add Cowtown’s copies of base cards after the base ones', () => {
    const base = buildDeck(false, ['base']);
    const more = buildDeck(false, BOTH).filter((id) => !base.includes(id));
    const ofBase = more.filter((id) => cards[kindOf(id)].set === 'base');
    expect(corners(ofBase)).toEqual(
      Object.entries(COWTOWN_COPIES)
        .flatMap(([kind, faces]) => faces.split(' ').map((face) => `${kind} ${face}`))
        .sort(),
    );
    expect(base.every((id) => buildDeck(false, BOTH).includes(id))).toBe(true);
  });

  it('keep the simple deck simple, whatever the sets', () => {
    const simple = buildDeck(true, BOTH);
    expect(simple.filter((id) => cards[kindOf(id)].later === true)).toEqual([]);
    expect(corners(simple)).toContain('shot 8♠');
  });

  it('make the deck a game is dealt from', () => {
    const players = ['a', 'b', 'c', 'd'];
    expect(allCards(create(players, 'plain', {}))).toHaveLength(80);
    expect(allCards(create(players, 'cow', { cowtown: true })).sort()).toEqual(
      buildDeck(false, BOTH).sort(),
    );
  });
});

describe('the characters dealt', () => {
  const setOf = (s: ReturnType<typeof create>) =>
    new Set(Object.values(s.people).map((p) => characters[p.character].set));

  it('come from the base game alone, unless Cowtown is chosen', () => {
    const seven = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const plain = Array.from({ length: 30 }, (_, i) => setOf(create(seven, `p${i}`, {})));
    expect(new Set(plain.flatMap((sets) => [...sets]))).toEqual(new Set(['base']));
    const both = Array.from({ length: 30 }, (_, i) =>
      setOf(create(seven, `c${i}`, { cowtown: true })),
    );
    expect(new Set(both.flatMap((sets) => [...sets]))).toEqual(new Set(BOTH));
  });

  it('keep no Cowtown character for a survivor once Cowtown is off', () => {
    const players = ['a', 'b', 'c', 'd'];
    const carried = {
      characters: { a: 'draw-three', b: 'heal', c: 'swap', d: 'two-flips' } as const,
      survivors: ['a', 'b'],
      sheriffs: ['a'],
    };
    const next = create(players, 'again', { keep: true }, carried);
    expect(characters[next.people.a?.character ?? 'heal'].set).toBe('base');
    expect(next.people.b?.character).toBe('heal');
  });
});
