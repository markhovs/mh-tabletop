/** White birds, flying in a wedge. */
import { Group } from 'three';

import { many, put, shapeOf } from '../garden';
import type { Materials } from '../materials';
import { at, ball, carve, paint, rod } from '../sculpt';
import { birdAt, type Course } from './courses';
import { unshaded } from './shapes';

const COUNT = 18;
/** The way of the wings, from a point near the body: `side` is left or right. */
const wing = (side: 1 | -1) =>
  paint(
    shapeOf(
      [
        [0, 0, 0.07],
        [side * 0.2, 0, 0.05],
        [0, 0, -0.06],
        [side * 0.2, 0, 0.05],
        [side * 0.42, 0, -0.07],
        [0, 0, -0.06],
      ].flat(),
      Array<number>(18).fill(1),
    ),
    '#fffaf0',
  );

export function makeBirds({ wing: white }: Materials) {
  const group = new Group();
  const body = carve([
    paint(ball(0.04, 1).scale(0.75, 0.7, 2.4), '#fffaf0'),
    at(paint(rod(0, 0.014, 0.09, 5), '#e8a04a'), 0, 0, 0.13, Math.PI / 2),
  ]);
  const parts = [
    { shape: wing(1), beats: 1 },
    { shape: wing(-1), beats: -1 },
    { shape: body, beats: 0 },
  ].map(({ shape, beats }) => ({
    mesh: unshaded(many(group, shape, white, COUNT)),
    beats,
  }));
  return {
    group,
    fly(course: Course, passed: number, seconds: number) {
      const swell = Math.sin(seconds * 0.4) * 0.4;
      for (let i = 0; i < COUNT; i++) {
        const { x, y, z, heading } = birdAt(course, passed, i);
        // Now and then one glides.
        const glides = Math.sin(seconds * 0.55 + i * 0.4) < -0.2;
        const beat = Math.sin(seconds * 4.6 + i * 1.3) * (glides ? 0.12 : 1);
        const height = y + swell + Math.sin(seconds * 0.9 + i * 2) * 0.06 - beat * 0.015;
        for (const { mesh, beats } of parts)
          put(mesh, i, (one) => {
            one.position.set(x, height, z + Math.sin(seconds * 0.5 + i) * 0.08);
            one.rotation.set(0, heading, beats * (beat * 0.75 + 0.1), 'YXZ');
          });
      }
      for (const { mesh } of parts) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
