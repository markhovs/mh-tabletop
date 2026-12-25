import { type BufferGeometry, Color } from 'three';

import { add, type Plot, shapeOf } from '../garden';
import { at, ball, carve, limb, lump, paint, TAU, vec } from '../sculpt';

const PIECES = 13;
const [SIDES, LAYERS] = [9, 5];

/** A chunk of rock that hangs in the air, wide at the top. */
function chunk(size: number, turn: number): BufferGeometry {
  const points: number[] = [];
  const colours: number[] = [];
  const colour = new Color();
  const ring = (layer: number, i: number) => {
    const a = ((i % SIDES) / SIDES) * TAU;
    const k = layer / LAYERS;
    const r =
      0.24 * size * (1 - k ** 1.6) * (0.86 + 0.22 * Math.sin(a * 3 + turn + layer));
    return [Math.cos(a) * r, -k * (0.95 + 0.4 * Math.sin(turn)), Math.sin(a) * r];
  };
  const face = (hue: string, shade: number, ...corners: number[][]) => {
    colour.set(hue).multiplyScalar(shade);
    for (const corner of corners) {
      points.push(...corner);
      colours.push(colour.r, colour.g, colour.b);
    }
  };
  for (let layer = 0; layer < LAYERS; layer++) {
    const hue = layer % 2 ? '#6b6472' : '#857b85';
    for (let i = 0; i < SIDES; i++) {
      const [a, b] = [ring(layer, i), ring(layer, i + 1)];
      const [c, d] = [ring(layer + 1, i), ring(layer + 1, i + 1)];
      face(hue, 1 - layer * 0.07, a, b, c, c, b, d);
    }
  }
  for (let i = 0; i < SIDES; i++) {
    face('#9b918c', 1, ring(0, i + 1), ring(0, i));
    face('#b8ad9f', 1, [0, 0.035, 0]);
  }
  return shapeOf(points, colours);
}

/** Broken rock around an empty hole, where the storm waits. */
export function hollow({ group, chance, materials, tick }: Plot) {
  const rock: BufferGeometry[] = [];
  const wood: BufferGeometry[] = [];
  for (let i = 0; i < PIECES; i++) {
    const a = (i / PIECES) * TAU + chance(0.12);
    const r = chance(0.74, 0.66);
    const size = chance(1.15, 0.85);
    const [x, z] = [Math.sin(a) * r, Math.cos(a) * r];
    const high = chance(0.09, -0.04);
    rock.push(at(chunk(size, chance(6)), x, high * 0.5, z, high, a, high));
    if (i % 4 !== 1) continue;
    // A dead tree that leans over the hole.
    const foot = high * 0.5;
    const up = (y: number) => foot + y * 1.15;
    wood.push(
      limb(
        [
          vec(x, foot - 0.02, z),
          vec(x + 0.02, up(0.18), z),
          vec(x + 0.12, up(0.34), z),
          vec(x + 0.3, up(0.42), z),
        ],
        0.028,
        0.006,
        '#5a4a48',
        7,
      ),
    );
    for (const [from, out, to] of [
      [0.2, 0.26, 0.3],
      [0.3, 0.34, 0.46],
      [0.37, 0.4, 0.36],
    ] as const)
      wood.push(
        limb(
          [
            vec(x + from * 0.3, up(from), z),
            vec(x + out * 0.8, up(from + 0.06), z + (to - 0.37) * 0.6),
            vec(x + out + 0.08, up(to), z + to - 0.37),
          ],
          0.012,
          0.003,
          '#5a4a48',
          5,
          7,
        ),
      );
  }
  add(group, carve(rock, 0.5), materials.land);
  add(group, carve(wood), materials.land);

  // Splinters that circle in the hole.
  for (let i = 0; i < 9; i++) {
    const splinter = add(
      group,
      carve(
        [paint(lump(ball(chance(0.075, 0.03), 1), 0.22, 4), '#77707c', 0.1, '#aca4a2')],
        0.4,
      ),
      materials.land,
      false,
    );
    const r = chance(0.38, 0.1);
    const start = chance(TAU);
    const high = chance(-0.05, -0.75);
    const speed = chance(0.3, 0.12);
    tick((seconds) => {
      const a = start + seconds * speed;
      splinter.position.set(
        Math.cos(a) * r,
        high + Math.sin(seconds + i) * 0.03,
        Math.sin(a) * r,
      );
      splinter.rotation.set(seconds * speed, seconds * speed * 1.3, 0);
    });
  }
}
