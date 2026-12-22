import { describe, expect, it } from 'vitest';

import { cards } from './cards';
import { characters } from './characters';
import { game } from './game';
import { refusals } from './messages';
import { deal, roles } from './roles';

/** The whole deck: every card with the values and suits of its copies. */
const DECK = {
  shot: 'A♠ 2♦ 3♦ 4♦ 5♦ 6♦ 7♦ 8♦ 9♦ 10♦ J♦ Q♦ K♦ A♦ 2♣ 3♣ 4♣ 5♣ 6♣ 7♣ 8♣ 9♣ Q♥ K♥ A♥',
  dodge: '10♣ J♣ Q♣ K♣ A♣ 2♠ 3♠ 4♠ 5♠ 6♠ 7♠ 8♠',
  beer: '6♥ 7♥ 8♥ 9♥ 10♥ J♥',
  saloon: '5♥',
  stagecoach: '9♠ 9♠',
  payday: '3♥',
  store: '9♣ Q♠',
  steal: 'J♥ Q♥ A♥ 8♦',
  drop: 'K♥ 9♦ 10♦ J♦',
  gatling: '10♥',
  ambush: 'K♦ A♦',
  duel: 'Q♦ J♠ 8♣',
  barrel: 'Q♠ K♠',
  mustang: '8♥ 9♥',
  scope: 'A♠',
  jail: 'J♠ 4♥ 10♠',
  dynamite: '2♥',
  repeater: '10♠ 10♣',
  range2: 'J♣ Q♣ K♠',
  range3: 'K♣',
  range4: 'A♣',
  range5: '8♠',
};

const entries = Object.entries(cards);
const base = entries.filter(([, card]) => card.set === 'base');
const named = [
  ...entries,
  ...Object.entries(characters),
  ...Object.entries(roles).map(
    ([id, r]) => [id, { name: r.name, text: r.goal }] as const,
  ),
];

describe('the cards', () => {
  it('are the eighty of the full deck in the base game', () => {
    const copies = Object.fromEntries(
      base.map(([kind, card]) => [kind, [...card.copies].sort()]),
    );
    const expected = Object.fromEntries(
      Object.entries(DECK).map(([kind, faces]) => [kind, faces.split(' ').sort()]),
    );
    expect(copies).toEqual(expected);
    expect(base.flatMap(([, card]) => card.copies)).toHaveLength(80);
  });

  it.each(entries)('%s has a range only if it is a weapon on the table', (_, card) => {
    if (card.range !== undefined) {
      expect(card.stays).toBe(true);
      expect(card.range).toBeGreaterThanOrEqual(1);
    }
  });
});

describe('names and texts', () => {
  it.each(named)('%s has a name and a text', (_, { name, text }) => {
    expect(name.trim()).toBe(name);
    expect(name).not.toBe('');
    expect(text.trim()).not.toBe('');
  });

  it('never give two things the same name', () => {
    const names = named.map(([, { name }]) => name);
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });

  it('cover the title and everything a player can be told', () => {
    expect(game.title).not.toBe('');
    expect(game.tagline).not.toBe('');
    expect(Object.values(refusals).filter((text) => text.trim() === '')).toEqual([]);
  });
});

describe('the characters', () => {
  it('are sixteen in the base game, with four lives, or three for the two hardest to hurt', () => {
    const lives = Object.entries(characters)
      .filter(([, c]) => c.set === 'base')
      .map(([id, c]) => [id, c.lives]);
    expect(lives).toHaveLength(16);
    expect(lives.filter(([, n]) => n !== 4)).toEqual([
      ['take-from-attacker', 3],
      ['own-mustang', 3],
    ]);
  });
});

describe('the roles', () => {
  const plain = Object.entries(deal).filter(([n]) => Number(n) >= 4 && Number(n) <= 7);

  it.each(plain)('add up for %s players, with one sheriff', (n, counts) => {
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(Number(n));
    expect(counts.sheriff).toBe(1);
    expect(counts.renegade).toBe(1);
  });

  it('bring the second deputy at seven and the third outlaw at six', () => {
    expect(plain.map(([, d]) => [d.outlaw, d.deputy])).toEqual([
      [2, 0],
      [2, 1],
      [3, 1],
      [3, 2],
    ]);
  });

  it('play three without a sheriff, and eight with two renegades', () => {
    expect(deal[3]).toEqual({ sheriff: 0, deputy: 1, outlaw: 1, renegade: 1 });
    expect(deal[8]).toEqual({ sheriff: 1, deputy: 2, outlaw: 3, renegade: 2 });
  });
});
