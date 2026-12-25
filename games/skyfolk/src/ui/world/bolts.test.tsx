import { expect, it } from 'vitest';

import { Bolts } from './bolts';
import { vec } from './sculpt';

/** The heights of the island over so many seconds. */
const heights = (bolts: Bolts, seconds: number) =>
  Array.from({ length: seconds * 50 }, () => bolts.tick(0.02));
const seen = ({ group }: Bolts) => group.children.filter(({ visible }) => visible).length;

it('a great bolt pushes the island down, which comes to rest where it was', () => {
  const bolts = new Bolts();
  heights(bolts, 2);
  expect(seen(bolts)).toBe(0);
  bolts.strike(vec(0, 4, 0), vec(), 1);
  const all = heights(bolts, 2);
  expect(Math.min(...all)).toBeLessThan(-0.05);
  expect(Math.min(...all)).toBeGreaterThan(-0.13);
  expect(all.at(-1)).toBe(0);
  expect(seen(bolts)).toBe(0);
  bolts.dispose();
});

it('a small one does not', () => {
  const bolts = new Bolts();
  bolts.strike(vec(0, 1, 0), vec(), 0.3);
  bolts.tick(0.02);
  expect(seen(bolts)).toBeGreaterThan(0);
  expect(heights(bolts, 1).every((high) => high === 0)).toBe(true);
  bolts.dispose();
});
