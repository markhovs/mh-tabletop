/** Paper lanterns in the winner's colour that rise from their homes and fill the sky. */
import {
  Color,
  type Group,
  type InstancedMesh,
  LatheGeometry,
  MeshBasicMaterial,
  Vector2,
} from 'three';

import type { SideId } from '../../content/people';
import { many, put, type Tick } from './garden';
import type { Spot } from './places';
import { paint, TAU } from './sculpt';

const COUNT = 220;
/** How long one rises, and how long it takes until all of them do, in seconds. */
const [RISE, ALL] = [15, 7];
/** How each side's colour looks with a light behind it. */
const GLOW = ['#ff5a3c', '#4f9bff', '#a796ff', '#d07bff', '#2fe0cc', '#eef3ff'] as const;
const WARM = '#ffb65c';
/** Its outline, from the opening below to the top. */
const PAPER = [
  [0.001, -0.1],
  [0.05, -0.1],
  [0.075, -0.05],
  [0.1, 0.03],
  [0.094, 0.085],
  [0.055, 0.12],
  [0.001, 0.13],
] as const;

/** Brightest at the flame, and darker towards the top. */
function lantern() {
  const shape = paint(
    new LatheGeometry(
      PAPER.map(([x, y]) => new Vector2(x, y)),
      12,
    ),
    '#fff',
  );
  const points = shape.getAttribute('position');
  const colours = shape.getAttribute('color');
  for (let i = 0; i < points.count; i++) {
    const high = Math.max(0, Math.min(1, (points.getY(i) + 0.1) / 0.22));
    const light = 1.75 - 1.35 * high;
    colours.setXYZ(i, light, light * (0.55 + light * 0.3), light * (0.4 + light * 0.34));
  }
  return shape;
}

export function riseLanterns(
  group: Group,
  homes: readonly Spot[],
  side: SideId,
  started: number,
): Tick {
  const mesh: InstancedMesh = many(
    group,
    lantern(),
    new MeshBasicMaterial({ vertexColors: true }),
    COUNT,
  );
  mesh.receiveShadow = false;
  const own = new Color(GLOW[side]).multiplyScalar(1.75);
  const warm = new Color(WARM).multiplyScalar(1.5);
  const all = Array.from({ length: COUNT }, (_, i) => {
    mesh.setColorAt(i, i % 3 === 0 ? warm : own);
    return {
      from: homes[i % homes.length] ?? { x: 0, z: 0 },
      late: (i / COUNT) ** 0.7 * ALL,
      speed: 0.5 + Math.random() * 0.55,
      turn: Math.random() * TAU,
      wide: 0.6 + Math.random() * 4.5,
      size: 0.75 + Math.random() * 0.7,
    };
  });
  return (seconds) => {
    all.forEach(({ from, late, speed, turn, wide, size }, i) => {
      const since = seconds - started - late;
      const t = Math.max(0, since) % RISE;
      const out = wide * (1 - Math.exp(-t * 0.16));
      put(mesh, i, (one) => {
        one.position.set(
          from.x + Math.sin(turn + t * 0.12) * out,
          0.4 + t * speed,
          from.z + Math.cos(turn + t * 0.12) * out,
        );
        one.rotation.set(Math.sin(t * 1.3 + turn) * 0.16, turn, 0);
        one.scale.setScalar(
          since < 0 ? 0 : size * Math.min(1, t * 1.6, (RISE - t) / 2.5),
        );
      });
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
}
