import { describe, expect, it } from 'vitest';

import { createRng, newSeed } from './rng';

describe('createRng', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = createRng('table-1');
    const b = createRng('table-1');
    const seqA = Array.from({ length: 1000 }, () => a.next());
    const seqB = Array.from({ length: 1000 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(seqA.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('differs between seeds', () => {
    const a = createRng('table-1');
    const b = createRng('table-2');
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).not.toEqual(seqB);
  });

  it('rolls a fair die', () => {
    const rng = createRng('dice');
    const counts = new Array<number>(6).fill(0);
    for (let i = 0; i < 60_000; i++) {
      const face = rng.int(6);
      counts[face] = (counts[face] ?? 0) + 1;
    }
    for (const count of counts) {
      expect(count).toBeGreaterThan(9_500);
      expect(count).toBeLessThan(10_500);
    }
  });

  it('shuffles into a permutation without mutating the input', () => {
    const input = Object.freeze(Array.from({ length: 52 }, (_, i) => i));
    const out = createRng('deck').shuffle(input);
    expect(out).not.toBe(input);
    expect([...out].sort((x, y) => x - y)).toEqual([...input]);
    expect(out).not.toEqual([...input]);
  });

  it('rejects an empty range', () => {
    expect(() => createRng('x').int(0)).toThrow(RangeError);
  });
});

describe('newSeed', () => {
  it('is 32 hex characters and random', () => {
    const a = newSeed();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newSeed()).not.toBe(a);
  });
});
