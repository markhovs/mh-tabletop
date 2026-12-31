import { expect, it } from 'vitest';

import { LARGE, SMALL } from '../../land';
import { chartOf } from '../../maps';
import { EMPTY, Eye } from './eye';
import { gardenAt, gardenNear, homeAt } from './places';

const eyeAt = (
  width: number,
  height: number,
  above = false,
  land = SMALL,
  [top, bottom] = [60, 150],
) => {
  const seen = land.corners.map((_, i) => ({
    ...homeAt(land, i),
    room: [10, 8] as const,
  }));
  const eye = new Eye(document.createElement('canvas'), true);
  eye.above = above;
  eye.resize({ ...EMPTY, width, height, top, bottom }, seen);
  eye.home();
  eye.camera.updateMatrixWorld();
  return eye;
};

it.each([
  [1440, 860, false],
  [1440, 860, true],
  [390, 780, false],
  [844, 390, false],
])(
  'finds each garden under a finger at %i×%i, from above: %s',
  (width, height, above) => {
    const eye = eyeAt(width, height, above);
    SMALL.hexes.forEach((_, hex) => {
      const { x, z } = gardenAt(SMALL, hex);
      const [left, top] = eye.project(x + 0.4, 0.1, z - 0.3);
      const spot = eye.ground(left, top, 0.1);
      expect(spot && gardenNear(SMALL, spot)).toBe(hex);
    });
    expect(gardenNear(SMALL, { x: 9, z: 0 })).toBeNull();
    eye.dispose();
  },
);

it('finds no garden in the sky, and says which way to one behind the camera', () => {
  const eye = eyeAt(1000, 800);
  const { camera } = eye;
  camera.position.set(0, 2, 0);
  camera.lookAt(0, 1.8, -10);
  camera.updateMatrixWorld();
  expect(eye.ground(500, 10, 0.1)).toBeNull();
  // It looks north: this is behind it, to the right and below.
  const [x, y] = eye.project(3, 0, 4);
  expect(x).toBeGreaterThan(1000);
  expect(y).toBeGreaterThan(400);
  expect(eye.project(-3, 0, 4)[0]).toBeLessThan(0);
  eye.dispose();
});

it.each([
  [1440, 860],
  [390, 780],
])('does not back away from a large island as it opens, at %i×%i', (width, height) => {
  const eye = eyeAt(width, height, false, LARGE);
  const way = eye.wayIn();
  way(0);
  const from = eye.camera.position.length();
  way(1);
  expect(from).toBeGreaterThan(eye.camera.position.length() * 0.88);
  eye.dispose();
});

it.each([
  [1440, 860],
  [1180, 820],
])('keeps a wide map clear of the banners, and large, at %i×%i', (width, height) => {
  // Four large islands' width in a row, and little of it behind one another.
  const seen = LARGE.corners.map((_, i) => {
    const { x, z } = homeAt(LARGE, i);
    return { x: x * 1.5, z: z * 0.8, room: [10, 8] as const };
  });
  const eye = new Eye(document.createElement('canvas'), true);
  const frame = { ...EMPTY, width, height, top: 10, bottom: 150 };
  const wide = (flags: number, below: number) => {
    eye.resize({ ...frame, flags, below }, seen);
    eye.home();
    eye.camera.updateMatrixWorld();
    return seen.map(({ x, z }) => eye.project(x, 0.25, z));
  };
  wide(0, 0);
  const free = eye.distance;
  for (const [x, y] of wide(536, 200)) expect(x > 536 || y > 200).toBe(true);
  expect(eye.distance).toBeLessThan(free * 1.4);
  eye.dispose();
});

it.each(['roost-6', 'world-6', 'kites-6', 'wonders-6'] as const)(
  'shows all of the largest maps on a phone: %s',
  (map) => {
    const { land } = chartOf(map);
    const eye = eyeAt(390, 780, false, land, [160, 343]);
    const { top, bottom, height } = eye.frame;
    for (const [i] of land.corners.entries()) {
      const { x, z } = homeAt(land, i);
      const [across, down] = eye.project(x, 0.25, z);
      expect(across).toBeGreaterThan(0);
      expect(across).toBeLessThan(390);
      expect(down).toBeGreaterThan(top);
      expect(down).toBeLessThan(height - bottom);
    }
    eye.dispose();
  },
);

it.each([
  [360, 640],
  [900, 640],
])('never makes gardens too small to read, at %i×%i', (width, height) => {
  const { land } = chartOf('roost-6');
  const eye = eyeAt(width, height, false, land, [201, 335]);
  // An upright phone looks from the side.
  const [[a, b], [c, d]] = [eye.project(-0.5, 0, 0), eye.project(0.5, 0, 0)];
  const [[e, f], [g, h]] = [eye.project(0, 0, -0.5), eye.project(0, 0, 0.5)];
  const across = Math.max(Math.hypot(c - a, d - b), Math.hypot(g - e, h - f));
  expect(across).toBeGreaterThan(14);
  eye.dispose();
});
