/** Paper lanterns that rise from the winner's homes. */

import type { Group } from 'three';
import { Color, type InstancedMesh, MeshBasicMaterial } from 'three';

import { SIDES } from '../../content/people';
import { many, put, type Tick } from './garden';
import type { Spot } from './places';
import { merge, paint, rod, TAU } from './sculpt';

const COUNT = 110;
/** How long one rises, in seconds. */
const RISE = 14;

export function riseLanterns(
  group: Group,
  homes: readonly Spot[],
  side: 0 | 1 | 2 | 3,
  started: number,
): { mesh: InstancedMesh; tick: Tick } {
  const shape = merge([
    paint(rod(0.045, 0.032, 0.085, 8), '#ffdf9a'),
    paint(rod(0.02, 0.046, 0.02, 8).translate(0, 0.052, 0), SIDES[side].colour),
  ]);
  const material = new MeshBasicMaterial({
    vertexColors: true,
    color: new Color().setScalar(1.9),
  });
  const mesh = many(group, shape, material, COUNT);
  mesh.receiveShadow = false;
  const all = Array.from({ length: COUNT }, (_, i) => ({
    from: homes[i % homes.length] ?? { x: 0, z: 0 },
    late: Math.random() * 5,
    speed: 0.35 + Math.random() * 0.4,
    turn: Math.random() * TAU,
    wide: 0.3 + Math.random() * 0.9,
  }));
  return {
    mesh,
    tick(seconds) {
      all.forEach(({ from, late, speed, turn, wide }, i) => {
        const t = (seconds - started - late) % RISE;
        const out = wide * Math.min(1, Math.max(0, t) * 0.25);
        put(mesh, i, (one) => {
          one.position.set(
            from.x + Math.sin(t * 0.5 + turn) * out,
            0.4 + t * speed,
            from.z + Math.cos(t * 0.4 + turn) * out,
          );
          one.rotation.set(Math.sin(t + turn) * 0.15, turn, 0);
          one.scale.setScalar(
            t < 0 ? 0 : Math.min(1.6, t * 2) * Math.min(1, (RISE - t) / 2),
          );
        });
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
