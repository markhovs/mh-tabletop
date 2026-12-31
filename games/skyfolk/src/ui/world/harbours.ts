/** A balloon on a small jetty, tied to the two places that can trade there. */
import { type BufferGeometry, Color, Group, SphereGeometry } from 'three';

import { GOOD_COLOURS } from '../../content/goods';
import { edgeOf } from '../../land';
import { landOf } from '../../maps';
import type { Board, Harbour } from '../../types';
import { add, type Tick } from './garden';
import { harbourSign } from './labels';
import type { Materials } from './materials';
import { LAMP } from './pieces';
import { harbourAt, homeAt } from './places';
import {
  at,
  ball,
  box,
  type Chance,
  carve,
  limb,
  merge,
  paint,
  rod,
  TAU,
  vec,
} from './sculpt';

const PLANKS = 8;
const STRIPES = 12;

/** A balloon with stripes of two colours, narrower below. */
function balloon(light: string, dark: string): BufferGeometry {
  const skin = new SphereGeometry(0.3, 24, 16);
  const points = skin.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const y = points.getY(i);
    if (y >= 0) continue;
    const k = 1 - (y / 0.3) ** 2 * 0.35;
    points.setXYZ(i, points.getX(i) * k, y * 1.25, points.getZ(i) * k);
  }
  const painted = paint(skin, light);
  const [at3, colours] = [
    painted.getAttribute('position'),
    painted.getAttribute('color'),
  ];
  const [a, b] = [new Color(light), new Color(dark)];
  for (let i = 0; i < at3.count; i += 3) {
    const x = at3.getX(i) + at3.getX(i + 1) + at3.getX(i + 2);
    const z = at3.getZ(i) + at3.getZ(i + 1) + at3.getZ(i + 2);
    const stripe = Math.floor((Math.atan2(x, z) / TAU + 1) * STRIPES) % 2;
    const { r, g, b: blue } = stripe ? a : b;
    for (let j = i; j < i + 3; j++) colours.setXYZ(j, r, g, blue);
  }
  return painted;
}

/** The balloon of a harbour with its sign, floating over the middle of its group. */
export function makeBalloon(
  good: Harbour['good'],
  { piece }: Materials,
  chance: Chance,
): { group: Group; tick: Tick; dispose(): void } {
  const light = good === null ? '#fff0d6' : GOOD_COLOURS[good];
  const dark =
    good === null ? '#c98a6a' : `#${new Color(light).multiplyScalar(0.6).getHexString()}`;
  const parts = [
    at(balloon(light, dark), 0, 0.92),
    ...[
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ].map(([a = 0, b = 0]) =>
      limb(
        [vec(a * 0.06, 0.3, b * 0.06), vec(a * 0.13, 0.66, b * 0.13)],
        0.006,
        0.006,
        '#6a4328',
        5,
        2,
      ),
    ),
    at(paint(box(0.15, 0.12, 0.15), '#8a5a34'), 0, 0.26),
    at(paint(ball(0.035, 1), LAMP), 0, 0.42),
  ];
  for (const part of parts) part.computeVertexNormals();
  const group = new Group();
  const flying = new Group();
  group.add(flying);
  const { geometry } = add(flying, merge(parts), piece);
  const sign = harbourSign(good);
  sign.position.set(0, 0.5, 0);
  flying.add(sign);
  const start = chance(6);
  return {
    group,
    tick(seconds) {
      flying.position.y = -0.6 + Math.sin(seconds * 0.8 + start) * 0.045;
      flying.rotation.y = Math.sin(seconds * 0.23 + start) * 0.3;
    },
    dispose() {
      geometry.dispose();
      sign.material.map?.dispose();
      sign.material.dispose();
    },
  };
}

export function makeHarbour(
  board: Board,
  { edge, good }: Harbour,
  materials: Materials,
  chance: Chance,
): { group: Group; tick: Tick } {
  const group = new Group();
  const land = landOf(board);
  const { x, z } = harbourAt(board, edge);
  const wood = [at(paint(rod(0.2, 0.15, 0.06, 9), '#8a6242', 0.1), x, -0.63, z)];
  for (const corner of edgeOf(land, edge).ends) {
    const home = homeAt(land, corner);
    const [dx, dz] = [home.x - x, home.z - z];
    const plank = (Math.hypot(dx, dz) / PLANKS) * 0.84;
    for (let i = 0; i < PLANKS; i++) {
      const f = (i + 0.5) / PLANKS;
      wood.push(
        at(
          paint(box(plank, 0.02, 0.13), '#b98a5a', 0.1),
          x + dx * f,
          -0.6 + 0.59 * f - Math.sin(f * Math.PI) * 0.07,
          z + dz * f,
          0,
          -Math.atan2(dz, dx),
        ),
      );
    }
  }
  add(group, carve(wood, 0.6), materials.piece);
  const flying = makeBalloon(good, materials, chance);
  flying.group.position.set(x, 0, z);
  group.add(flying.group);
  return { group, tick: flying.tick };
}
