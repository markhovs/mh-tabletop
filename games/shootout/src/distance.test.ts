import { describe, expect, it } from 'vitest';

import { distance, inReach, reach } from './distance';
import { type TestSeat, table } from './testing';

const IDS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;

/** Six around a table, in this order, clockwise. */
const six = (over: Partial<Record<(typeof IDS)[number], TestSeat>> = {}) =>
  table(Object.fromEntries(IDS.map((id) => [id, over[id] ?? {}])));

describe('distance', () => {
  it('counts the places between two players, the shorter way round', () => {
    const s = six();
    expect(IDS.slice(1).map((to) => distance(s, 'a', to))).toEqual([1, 2, 3, 2, 1]);
  });

  it('is one less through a scope, only for its owner, and never under one', () => {
    const s = six({ a: { table: ['scope'] } });
    expect(IDS.slice(1).map((to) => distance(s, 'a', to))).toEqual([1, 1, 2, 1, 1]);
    expect(distance(s, 'd', 'a')).toBe(3);
  });

  it('is one more to someone on a mustang, only for the others', () => {
    const s = six({ a: { table: ['mustang'] } });
    expect(IDS.slice(1).map((from) => distance(s, from, 'a'))).toEqual([2, 3, 4, 3, 2]);
    expect(distance(s, 'a', 'd')).toBe(3);
  });

  it('takes a scope and a mustang together', () => {
    const s = six({ a: { table: ['scope'] }, c: { table: ['mustang'] } });
    expect(distance(s, 'a', 'c')).toBe(2);
  });

  it('adds what a character always has to the real card', () => {
    const s = six({
      a: { character: 'own-scope', table: ['scope'] },
      d: { character: 'own-mustang', table: ['mustang'] },
    });
    expect(distance(s, 'b', 'd')).toBe(4);
    expect(distance(s, 'a', 'd')).toBe(3);
    expect(distance(s, 'a', 'e')).toBe(1);
  });

  it('skips whoever is out', () => {
    const s = six({ b: { out: true }, c: { out: true } });
    expect(distance(s, 'a', 'd')).toBe(1);
  });
});

describe('reach', () => {
  it('is one place without a weapon, and the weapon’s with one', () => {
    const s = six({
      b: { table: ['repeater'] },
      c: { table: ['range2'] },
      d: { table: ['range3'] },
      e: { table: ['range4'] },
      f: { table: ['mustang', 'range5'] },
    });
    expect(IDS.map((id) => reach(s, id))).toEqual([1, 1, 2, 3, 4, 5]);
  });

  it('never changes a distance', () => {
    expect(distance(six({ f: { table: ['range5'] } }), 'f', 'c')).toBe(3);
  });

  it('meets the distance exactly', () => {
    const s = six({ a: { table: ['range2'] } });
    expect(IDS.slice(1, 4).map((to) => inReach(s, 'a', to))).toEqual([true, true, false]);
  });
});
