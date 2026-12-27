/** The raider: a black ship with torn red sails and burning eyes. */
import { type BufferGeometry, Group } from 'three';

import { add, type Tick } from './garden';
import type { Materials } from './materials';
import { LAMP, sail } from './pieces';
import { at, ball, box, carve, lump, paint, rod } from './sculpt';

const [HULL, EDGE, CLOTH, BONE] = ['#241c2c', '#4a3448', '#d3303a', '#d8cbb8'];

/** Cloth that the wind has torn, on one side of a mast. */
const torn = (side: 1 | -1, high: number) =>
  sail(
    [
      [0, 0],
      [side * 0.34, high * 0.16],
      [side * 0.25, high * 0.34],
      [side * 0.4, high * 0.5],
      [side * 0.22, high * 0.66],
      [side * 0.26, high * 0.9],
      [0, high],
    ],
    CLOTH,
    0.014,
  );

const ship = (): BufferGeometry =>
  carve(
    [
      at(
        paint(lump(ball(0.3, 2), 0.07, 3).scale(1.9, 0.62, 0.82), HULL, 0.1, EDGE),
        0,
        0.42,
      ),
      ...[-0.28, 0.16].map((x) => at(paint(rod(0.014, 0.02, 0.62, 6), EDGE), x, 0.82)),
      at(torn(1, 0.56), 0.17, 0.52),
      at(torn(1, 0.5), -0.27, 0.52),
      at(torn(-1, 0.5), -0.29, 0.52),
      // Teeth along the keel, and a horn in front.
      ...[0, 1, 2, 3, 4, 5, 6].map((i) =>
        at(
          paint(rod(0, 0.035, 0.18, 5), BONE),
          -0.42 + i * 0.14,
          0.3 + Math.abs(i - 3) * 0.012,
          0,
          3.14,
        ),
      ),
      at(paint(rod(0, 0.06, 0.34, 6).rotateZ(-Math.PI / 2), BONE), 0.7, 0.43),
      ...[-1, 1].flatMap((side) => [
        at(paint(ball(0.045, 1), LAMP), 0.42, 0.5, side * 0.14),
        at(paint(box(0.36, 0.012, 0.24), EDGE), -0.06, 0.4, side * 0.32, side * 0.3),
      ]),
    ],
    0.6,
  );

export function makeRaider({ piece }: Materials): { group: Group; tick: Tick } {
  const group = new Group();
  const body = add(group, ship(), piece);
  body.rotation.y = 2.5;
  body.scale.setScalar(1.12);
  return {
    group,
    tick(seconds) {
      body.position.y = Math.sin(seconds * 1.1) * 0.05;
      body.rotation.x = Math.sin(seconds * 0.8) * 0.06;
    },
  };
}
