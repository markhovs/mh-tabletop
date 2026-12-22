import { describe, expect, it } from 'vitest';

import { cards } from './content/cards';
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
