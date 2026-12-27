import { type BufferGeometry, CircleGeometry, Color, type Vector3 } from 'three';

import { add, drift, land, many, type Plot, put, spread, tinted, tufts } from '../garden';
import { at, ball, carve, limb, lump, merge, paint, step, vec, wave } from '../sculpt';

const LIGHT = new Color('#f0d67e');
/** Where the trees stand, and how large each is. */
const TREES = [
  [-0.36, -0.26, 1.12],
  [0.4, -0.34, 0.92],
  [0.5, 0.2, 0.6],
] as const;
const CROWNS = 9;
const LEAVES = 22;

const relief = (x: number, z: number) =>
  0.1 + 0.06 * wave(x, z, 3) + 0.1 * step(0.6, 0, Math.hypot(x, z + 0.15));

const meadow = (colour: Color, x: number, z: number) => {
  colour.set('#b98d2f').lerp(LIGHT, step(-0.1, 0.5, wave(x * 1.6, z * 1.6, 1)));
};

/** Old trees with leaves of gold, among stones of amber: it gives any good. */
export function golden(plot: Plot) {
  const { group, chance, materials } = plot;
  land(plot, relief, meadow, ['#8d6b3a', '#c0964c', '#6d4f2c']);

  const wood: BufferGeometry[] = [];
  const crowns: BufferGeometry[] = [];
  const leaves: { at: Vector3; out: Vector3 }[] = [];
  for (const [x, z, size] of TREES) {
    const foot = relief(x, z);
    const top = vec(x, foot + 0.5 * size, z);
    wood.push(
      limb(
        [vec(x, foot - 0.04, z), vec(x + 0.05, foot + 0.25 * size, z), top],
        0.06 * size,
        0.03 * size,
        '#efe3c8',
      ),
    );
    for (let i = 0; i < CROWNS; i++) {
      const turn = i * 2.4;
      const r = Math.sqrt(i / CROWNS) * 0.3 * size;
      const wide = chance(0.13, 0.09) * size;
      const middle = vec(
        x + Math.cos(turn) * r,
        top.y + (0.2 - r * 0.55) * size,
        z + Math.sin(turn) * r,
      );
      crowns.push(
        at(
          paint(
            lump(ball(wide, 2), 0.15, 2).scale(1.1, 0.8, 1.1),
            '#c4821a',
            0.12,
            '#ffd65a',
          ),
          middle.x,
          middle.y,
          middle.z,
        ),
      );
      for (let j = 0; j < LEAVES; j++) {
        const out = vec(chance(1, -1), chance(1, -0.4), chance(1, -1)).normalize();
        const far = wide * chance(1.3, 1);
        const from = out.clone().multiply(vec(1.1 * far, 0.8 * far, 1.1 * far));
        leaves.push({ at: middle.clone().add(from), out });
      }
    }
  }
  add(group, carve(wood), materials.land);
  add(group, carve(crowns, 1.2), materials.leaf);
  const shape = paint(new CircleGeometry(0.026, 3), '#ffffff');
  const mesh = many(group, shape, materials.leaf, leaves.length);
  leaves.forEach(({ at: { x, y, z }, out }, i) => {
    put(mesh, i, (one) => {
      one.position.set(x, y, z);
      one.lookAt(x + out.x, y + out.y + 0.3, z + out.z);
      one.scale.setScalar(chance(1.4, 0.8));
    });
    tinted(mesh, i, ['#fff0a8', '#ffd24a', '#ffbf2e']);
  });

  const stones = spread(chance, 14, 0.3, 0.75, 0.16).map(([x, z]) =>
    at(paint(ball(chance(0.055, 0.03), 1), '#ffb52e'), x, relief(x, z) + 0.02, z),
  );
  add(group, merge(stones), materials.amber);
  tufts(plot, 110, relief, ['#f0cf62', '#d9ad3c', '#ffe9a0']);
  drift(plot, {
    always: 14,
    colours: ['#ffe27a', '#ffc93c'],
    from: () => [Math.random() * 1.1 - 0.6, 0.7, Math.random() * 0.7 - 0.5],
    speed: [0.05, -0.06, 0.03],
    size: 0.02,
    material: 'amber',
  });
}
