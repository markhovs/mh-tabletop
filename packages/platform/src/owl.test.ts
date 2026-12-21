import { describe, expect, it } from 'vitest';

import { freeOwl, OWL_PARTS, type Owl, owlFor, randomOwl, zOwl } from './owl';

const owl = (colour: number, tufts = 0, eyes = 0, extra = 0): Owl => ({
  colour,
  tufts,
  eyes,
  extra,
});

describe('an owl', () => {
  it('is made of parts there are enough of for a full table to differ in colour', () => {
    expect(OWL_PARTS).toEqual({ colour: 10, tufts: 4, eyes: 4, extra: 6 });
  });

  it('is read only when every part is one there is', () => {
    expect(zOwl.safeParse(owl(9, 3, 3, 5)).success).toBe(true);
    for (const bad of [
      owl(10),
      owl(-1),
      owl(1.5),
      { ...owl(0), tufts: 4 },
      { ...owl(0), extra: 6 },
      { ...owl(0), hat: 1 },
      { colour: 0, tufts: 0, eyes: 0 },
    ]) {
      expect(zOwl.safeParse(bad).success).toBe(false);
    }
  });

  it('is the same for the same seat, and differs between seats', () => {
    expect(owlFor('seat-1')).toEqual(owlFor('seat-1'));
    expect(zOwl.safeParse(owlFor('seat-1')).success).toBe(true);
    const many = new Set(
      Array.from({ length: 40 }, (_, i) => JSON.stringify(owlFor(`seat-${i}`))),
    );
    expect(many.size).toBeGreaterThan(30);
  });
});

describe('a free owl', () => {
  it('stays as it is while nobody else has its colour', () => {
    expect(freeOwl(owl(3, 1, 2, 4), [owl(2), owl(4)])).toEqual(owl(3, 1, 2, 4));
  });

  it('takes the nearest colour nobody has, and keeps the rest of the owl', () => {
    expect(freeOwl(owl(3, 1, 2, 4), [owl(3), owl(4)])).toEqual(owl(2, 1, 2, 4));
    expect(freeOwl(owl(3, 1, 2, 4), [owl(3), owl(2)])).toEqual(owl(4, 1, 2, 4));
    // Round the end of the colours, back to the start.
    expect(freeOwl(owl(9), [owl(9), owl(8)])).toEqual(owl(0));
  });

  it('keeps its colour when every colour is taken, rather than failing', () => {
    const all = Array.from({ length: OWL_PARTS.colour }, (_, i) => owl(i));
    expect(freeOwl(owl(5, 1), all)).toEqual(owl(5, 1));
  });
});

describe('a random owl', () => {
  it('is any owl there is, in a colour nobody has', () => {
    const taken = [owl(0), owl(1), owl(2)];
    let i = 0;
    const rolls = [0, 0.99, 0.5, 0.25, 0.75];
    const random = () => rolls[i++ % rolls.length] ?? 0;
    for (let n = 0; n < 20; n++) {
      const dealt = randomOwl(random, taken);
      expect(zOwl.safeParse(dealt).success).toBe(true);
      expect(taken.map(({ colour }) => colour)).not.toContain(dealt.colour);
    }
  });
});
