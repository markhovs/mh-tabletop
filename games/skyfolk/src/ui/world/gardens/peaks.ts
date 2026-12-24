import { type BufferGeometry, Color } from 'three';

import { add, drift, isClear, land, type Plot } from '../garden';
import {
  at,
  ball,
  carve,
  lump,
  merge,
  outwards,
  paint,
  rod,
  step,
  TAU,
  wave,
} from '../sculpt';

const FROST = new Color('#c2d3d6');
const [DEEP, BRIGHT] = ['#1f8a9c', '#a5ece2'];

/** Every crystal: where, how high and wide, and how it leans. */
const CRYSTALS = [
  [-0.08, -0.3, 1.3, 0.15, -0.08, 0.1],
  [0.2, -0.24, 0.92, 0.115, 0.02, -0.32],
  [-0.36, -0.2, 0.8, 0.11, 0.06, 0.42],
  [0.05, -0.56, 0.72, 0.1, -0.42, -0.08, '#4a7fc0', '#c3dcff'],
  [-0.14, 0, 0.42, 0.07, 0.5, 0.16],
  [0.42, -0.06, 0.4, 0.06, 0.3, -0.5],
  [-0.56, 0.1, 0.32, 0.05, 0.2, 0.5],
  [0.55, 0.3, 0.26, 0.045, 0.2, -0.3],
  [-0.44, 0.46, 0.2, 0.035, 0.3, 0.2],
] as const;

/** The highest land: a few great leaning crystals. */
export function peaks(plot: Plot) {
  const { group, chance, materials } = plot;
  const relief = (x: number, z: number) =>
    0.08 +
    0.2 * step(0.75, 0.1, Math.hypot(x + 0.05, z + 0.25)) +
    0.05 * wave(x * 1.4, z * 1.4, 6);
  land(plot, relief, (colour, x, z) =>
    colour.set('#8f9a9c').lerp(FROST, step(-0.1, 0.4, wave(x, z, 2) + relief(x, z))),
  );

  const glass: BufferGeometry[] = [];
  for (const [x, z, high, r, leanX, leanZ, low = DEEP, top = BRIGHT] of CRYSTALS) {
    const crystal = merge([
      rod(r * 0.86, r, high * 0.8, 6)
        .translate(0, high * 0.4, 0)
        .toNonIndexed(),
      rod(0, r * 0.86, high * 0.24, 6)
        .translate(0, high * 0.92, 0)
        .toNonIndexed(),
    ]);
    glass.push(
      at(
        paint(crystal, low, 0.06, top),
        x,
        relief(x, z) - 0.1,
        z,
        leanX,
        chance(2),
        leanZ,
      ),
    );
  }
  const rock: BufferGeometry[] = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU;
    const r = chance(0.66, 0.36);
    const [x, z] = [Math.cos(a) * r - 0.03, Math.sin(a) * r * 0.8 - 0.2];
    const s = chance(0.13, 0.05);
    if (outwards(x, z) >= 0.8 || !isClear(x, z)) continue;
    rock.push(
      at(
        paint(lump(ball(s, 1), 0.2, 3).scale(1, 0.85, 1), '#6e7a80', 0.1, '#d3dedd'),
        x,
        relief(x, z),
        z,
        0,
        chance(6),
      ),
    );
  }
  add(group, carve(rock, 0.45), materials.land);
  add(group, merge(glass), materials.crystal);
  drift(plot, {
    always: 12,
    colours: ['#eaffff', '#bff0ec'],
    from: () => [
      Math.random() * 1.2 - 0.6,
      0.3 + Math.random() * 0.7,
      Math.random() * 0.9 - 0.6,
    ],
    speed: [0.01, 0.04, 0.01],
    size: 0.009,
  });
}
