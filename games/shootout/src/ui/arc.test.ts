import { describe, expect, it } from 'vitest';

import { arc } from './arc';

const from = { x: 0, y: 0, width: 50 };
const to = { x: 200, y: 100, width: 100 };

describe('how a card flies', () => {
  it('leaves from one place and lies flat in the other, at its size', () => {
    const path = arc(from, to, 10);
    expect(path.at(0)).toMatchObject({ x: 0, y: 0, width: 50, turned: 10, offset: 0 });
    expect(path.at(-1)).toMatchObject({ x: 200, y: 100, width: 100, offset: 1 });
    expect(path.at(-1)?.turned).toBeCloseTo(0);
  });

  it('goes up in a curve, and is largest on the way', () => {
    const path = arc(from, to, 10);
    for (const { x, y, offset } of path.slice(1, -1)) {
      // Above the straight line between the two.
      if (offset > 0.1 && offset < 0.9) expect(y).toBeLessThan(x / 2 - 1);
    }
    expect(Math.max(...path.map(({ width }) => width))).toBeGreaterThan(100);
  });

  it('never strays far, however near the two are', () => {
    const near = arc(from, { x: 20, y: 0, width: 50 }, 10);
    expect(Math.min(...near.map(({ y }) => y))).toBeGreaterThan(-20);
  });

  it('moves on from one step to the next', () => {
    const offsets = arc(from, to, 10).map(({ offset }) => offset);
    expect(offsets).toEqual(offsets.toSorted((a, b) => a - b));
    expect(new Set(offsets).size).toBe(offsets.length);
  });
});
