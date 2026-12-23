import { describe, expect, it } from 'vitest';

import { arrange, type Box, spotOf } from './layout';

/** Screens, with what the frame covers of them at the top and the bottom. */
const SCREENS = [
  [360, 640, 60, 165],
  [390, 664, 60, 165],
  [390, 844, 60, 182],
  [740, 340, 56, 92],
  [844, 390, 56, 92],
  [820, 1180, 64, 166],
  [1024, 768, 64, 156],
  [1180, 820, 64, 156],
  [1280, 720, 64, 156],
  [1600, 900, 70, 184],
  [1920, 1080, 76, 190],
  [3200, 1340, 90, 200],
] as const;

const overlap = (a: Box, b: Box) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) > 0.5 &&
  Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) > 0.5;

describe.each(SCREENS)('a bridge of %i×%i', (width, height, top, bottom) => {
  const stage = { width, height, unit: 16, piece: height < 480 ? 0.75 : 1 };
  const insets = { top, right: 0, bottom, left: 0 };

  it.each([1, 2, 3, 4, 5])('has room for %i others, and for a hologram', (count) => {
    const { seats, holo, shape } = arrange(count, stage, insets);
    expect(seats).toHaveLength(count);
    for (const [i, a] of seats.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width).toBeLessThanOrEqual(width);
      expect(a.y).toBeGreaterThanOrEqual(top);
      // The clock is drawn under a seat.
      const withClock = { ...a, height: a.height + 11 };
      for (const b of seats.slice(i + 1)) expect(overlap(withClock, b)).toBe(false);
    }
    expect(holo.width).toBeGreaterThanOrEqual(shape === 'short' ? 90 : 130);
    expect(holo.y - (holo.width * 4) / 3).toBeGreaterThanOrEqual(top);
  });

  it('seats people in turn order, from your left', () => {
    const { seats, shape } = arrange(5, stage, insets);
    const middles = seats.map(({ x, width: w }) => x + w / 2);
    expect(middles[1]).toBeLessThan(width / 2);
    expect(middles[3]).toBeGreaterThan(width / 2);
    if (shape === 'short') return;
    expect(seats[0]?.y).toBeGreaterThan(seats[1]?.y ?? 0);
    expect(seats[4]?.y).toBeGreaterThan(seats[3]?.y ?? 0);
  });

  it('covers the whole stage with the bridge', () => {
    const { room } = arrange(5, stage, insets);
    expect(room.x).toBeLessThanOrEqual(0);
    expect(room.y).toBeLessThanOrEqual(0);
    expect(room.x + room.width).toBeGreaterThanOrEqual(width - 0.01);
    expect(room.y + room.height).toBeGreaterThanOrEqual(height - 0.01);
  });
});

it('finds everyone', () => {
  const places = {
    seats: [{ x: 10, y: 20, width: 100, height: 50 }],
    you: { x: 1, y: 2 },
  };
  expect(spotOf(places, ['ana'], 'ana')).toEqual({ x: 60, y: 45 });
  expect(spotOf(places, ['ana'], 'you')).toEqual({ x: 1, y: 2 });
});
