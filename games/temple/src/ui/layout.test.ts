import { describe, expect, it } from 'vitest';

import { arrange, type Box } from './layout';

/** Screens, with what the frame covers of them at the top and the bottom. */
const SCREENS = [
  [360, 640, 60, 196],
  [390, 664, 60, 200],
  [390, 844, 60, 200],
  [740, 340, 56, 92],
  [844, 390, 56, 96],
  [820, 1180, 64, 190],
  [1024, 768, 64, 170],
  [1180, 820, 64, 180],
  [1280, 720, 64, 176],
  [1600, 900, 70, 200],
  [1920, 1080, 76, 220],
  [3200, 1340, 90, 270],
] as const;

const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 &&
  Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5;

describe.each(SCREENS)('a hall of %i×%i', (width, height, top, bottom) => {
  const stage = { width, height, unit: 16, piece: height < 480 ? 0.75 : 1 };
  const insets = { top, right: 0, bottom, left: 0 };

  it.each([2, 3, 4, 5, 6, 7, 8, 9])('has room for %i others', (count) => {
    const { seats, board, say, door } = arrange(count, stage, insets);
    expect(seats).toHaveLength(count);
    const things = [...seats, board, say];
    for (const [i, a] of things.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width).toBeLessThanOrEqual(width);
      expect(a.y).toBeGreaterThanOrEqual(top);
      expect(a.y + a.height).toBeLessThanOrEqual(height);
      for (const b of things.slice(i + 1)) expect(overlap(a, b)).toBe(false);
    }
    expect(door).toBeGreaterThanOrEqual(20);
  });

  it('seats people around it in turn order, from your left', () => {
    const { seats, ring } = arrange(9, stage, insets);
    if (ring === null) return;
    const side = seats.map(({ x, width: w }) =>
      x + w / 2 < width / 3 ? 'left' : x + w / 2 > (width * 2) / 3 ? 'right' : 'middle',
    );
    expect(side.slice(0, 3)).toEqual(['left', 'left', 'left']);
    expect(side.slice(6)).toEqual(['right', 'right', 'right']);
    // Up the left, along the top, down the right.
    expect(seats[0]?.y).toBeGreaterThan(seats[2]?.y ?? 0);
    expect(seats[6]?.y).toBeLessThan(seats[8]?.y ?? 0);
  });
});

it('puts the board on the altar wherever there is a hall around it', () => {
  const at = (width: number, height: number) =>
    arrange(
      9,
      { width, height, unit: 16, piece: 1 },
      { top: 64, right: 0, bottom: 180, left: 0 },
    );
  expect(at(1180, 820).ring).not.toBeNull();
  expect(at(820, 1180).ring).not.toBeNull();
  expect(at(390, 844).ring).toBeNull();
});
