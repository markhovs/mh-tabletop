/** Sky liners: long striped airships with fins and lit cabins, unlike anything you play with. */
import {
  type BufferGeometry,
  Color,
  Group,
  type Mesh,
  PlaneGeometry,
  SphereGeometry,
} from 'three';

import type { Materials } from '../materials';
import { LAMP } from '../pieces';
import { at, ball, box, limb, merge, paint, rod, TAU, vec } from '../sculpt';
import { type Course, linerAt } from './courses';
import { add, dye, join } from './shapes';

const FLEET = [
  { light: '#fff1da', dark: '#d8596a', size: 1.25 },
  { light: '#f3e6ff', dark: '#6c63c9', size: 0.95 },
  { light: '#fff3d2', dark: '#3f9f98', size: 0.8 },
] as const;
const STRIPES = 14;
const GOLD = new Color('#e6b75c');
/** Half as wide and as high as it is, where it is thickest. */
const [WIDE, HIGH] = [0.4, 0.38];

function hull(light: string, dark: string): BufferGeometry {
  const shape = new SphereGeometry(1, 56, 24).rotateX(Math.PI / 2);
  const points = shape.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const z = points.getZ(i);
    const slim = z < 0 ? 1 - 0.3 * z * z : 1;
    points.setXYZ(
      i,
      points.getX(i) * WIDE * slim,
      points.getY(i) * HIGH * slim,
      z * 1.25,
    );
  }
  const skin = paint(shape, light);
  const [a, b] = [new Color(light), new Color(dark)];
  dye(skin, (x, y, z) => {
    if (Math.abs(z) > 1.1 || Math.abs(Math.abs(z) - 0.55) < 0.05) return GOLD;
    const stripe = Math.floor((Math.atan2(x / WIDE, y / HIGH) / TAU + 1) * STRIPES);
    return stripe % 2 === 0 ? b : a;
  });
  return skin;
}

function tail(colour: string): BufferGeometry[] {
  return [0, 1, 2, 3].map((i) => {
    const shape = new PlaneGeometry(0.5, 0.5, 8, 8);
    const points = shape.getAttribute('position');
    for (let k = 0; k < points.count; k++) {
      const out = points.getX(k) * 2 + 0.5;
      const along = 0.5 - points.getY(k) * 2;
      points.setXYZ(
        k,
        0.14 + 0.44 * out * (1 - 0.12 * Math.cos(along * TAU)),
        0,
        -1.34 + (0.62 - 0.34 * out * out) * along,
      );
    }
    const turn = (i * Math.PI) / 2 + Math.PI / 4;
    return at(paint(shape, colour, 0, '#e9b45c'), 0, 0, 0, 0, 0, turn);
  });
}

function cabin(): BufferGeometry[] {
  const parts = [
    at(paint(box(0.24, 0.14, 0.9), '#7b4b34', 0.1), 0, -0.53, 0.06),
    at(paint(box(0.29, 0.03, 0.96), '#d3a765'), 0, -0.45, 0.06),
    at(paint(ball(0.05, 1), LAMP), 0, -0.02, 1.28),
  ];
  for (const side of [-1, 1]) {
    for (const z of [-0.28, -0.04, 0.2, 0.42])
      parts.push(at(paint(box(0.02, 0.065, 0.1), LAMP), side * 0.125, -0.52, z));
    parts.push(
      at(
        paint(rod(0.06, 0.075, 0.26, 10), '#b98a4e'),
        side * 0.52,
        -0.24,
        -0.2,
        Math.PI / 2,
      ),
      limb(
        [vec(side * 0.3, -0.24, -0.2), vec(side * 0.5, -0.24, -0.2)],
        0.02,
        0.02,
        '#7b4b34',
        5,
        2,
      ),
      at(paint(ball(0.04, 1), LAMP), side * 0.52, -0.24, -0.02),
    );
  }
  return parts;
}

const propeller = () =>
  merge(
    [0, 1, 2].map((i) =>
      at(paint(box(0.035, 0.3, 0.012), '#f1dfbf'), 0, 0, 0, 0, 0, (i * TAU) / 3),
    ),
  );

export function makeLiners({ silk, piece, land }: Materials) {
  const group = new Group();
  const propellers: Mesh[] = [];
  const fleet = FLEET.map(({ light, dark, size }) => {
    const liner = new Group();
    add(liner, join([hull(light, dark), ...tail(dark)], 0.6), silk);
    add(liner, join(cabin(), 0.6), piece);
    for (const side of [-1, 1]) {
      const turning = add(liner, propeller(), land);
      turning.position.set(side * 0.52, -0.24, -0.35);
      propellers.push(turning);
    }
    group.add(liner);
    return { liner, size };
  });
  const FIT = { wide: 0.78, narrow: 0.68, upright: 1 };
  return {
    group,
    fly(
      course: Course,
      passed: number,
      seconds: number,
      dip: (which: number, x: number, z: number) => number,
    ) {
      for (const [i, { liner, size }] of fleet.entries()) {
        const { x, y, z, heading } = linerAt(course, passed, i);
        const bob = Math.sin(seconds * 0.5 + i * 2) * 0.14;
        liner.position.set(x, y + bob - dip(i, x, z), z);
        liner.rotation.set(
          Math.sin(seconds * 0.4 + i) * 0.03,
          heading,
          Math.sin(seconds * 0.5 + i) * 0.05,
        );
        liner.scale.setScalar(size * FIT[course.room]);
      }
      for (const turning of propellers) turning.rotation.z = seconds * 7;
    },
  };
}
