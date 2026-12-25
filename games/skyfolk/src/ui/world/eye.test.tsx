import { expect, it } from 'vitest';

import { LARGE, SMALL } from '../../land';
import { Eye } from './eye';
import { gardenAt, gardenNear, homeAt } from './places';

const eyeAt = (width: number, height: number, above = false, land = SMALL) => {
  const seen = land.corners.map((_, i) => ({
    ...homeAt(land, i),
    room: [10, 8] as const,
  }));
  const eye = new Eye(document.createElement('canvas'), true);
  eye.above = above;
  eye.resize({ width, height, top: 60, right: 0, bottom: 150, left: 0 }, seen);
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
