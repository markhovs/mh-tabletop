import { type BufferGeometry, Color, type Vector3 } from 'three';

import {
  add,
  drift,
  land,
  many,
  type Plot,
  put,
  shapeOf,
  tinted,
  tufts,
} from '../garden';
import {
  at,
  ball,
  box,
  carve,
  limb,
  lump,
  merge,
  outwards,
  paint,
  rod,
  step,
  TAU,
  vec,
  wave,
} from '../sculpt';

const PETALS = ['#fff0ee', '#f9a9bb', '#ffd0d8', '#ee8aa4', '#ffe0e2'];
const BLUSH = new Color('#e9a9b6');

/** One blossom: five petals, dark at the heart. */
function blossom(): BufferGeometry {
  const [heart, tip] = [
    [0.8, 0.42, 0.5],
    [1, 1, 1],
  ] as const;
  return merge(
    [0, 1, 2, 3, 4].map((i) =>
      shapeOf(
        [
          ...[0, 0, 0, 0.012, 0.019, 0.006, 0, 0.036, 0.009],
          ...[0, 0, 0, 0, 0.036, 0.009, -0.012, 0.019, 0.006],
        ],
        [...heart, ...tip, ...tip, ...heart, ...tip, ...tip],
      ).rotateZ((i * TAU) / 5),
    ),
  );
}

/** Old twisted trees with wide crowns, and roots that hang over the edge. */
export function orchard(plot: Plot) {
  const { group, chance, materials, x: shift } = plot;
  const relief = (x: number, z: number) =>
    0.1 + 0.07 * wave(x, z, shift) + 0.05 * step(0.3, -0.6, z);
  land(plot, relief, (colour, x, z) =>
    colour.set('#7da653').lerp(BLUSH, step(0.05, 0.5, wave(x * 1.7, z * 1.7, 2)) * 0.65),
  );

  const wood: BufferGeometry[] = [];
  const crowns: BufferGeometry[] = [];
  /** Where blossoms sit, and which way they look. */
  const blossoms: { at: Vector3; out: Vector3 }[] = [];

  const tree = (x: number, z: number, s: number, lean: number) => {
    const foot = relief(x, z) - 0.03;
    const top = vec(x + lean * 0.22 * s, foot + 0.52 * s, z - 0.04);
    wood.push(
      limb(
        [
          vec(x, foot - 0.03, z),
          vec(x + Math.cos(1) * 0.05 * s, foot + 0.2 * s, z + Math.sin(1) * 0.05 * s),
          vec(x - lean * 0.08 * s, foot + 0.34 * s, z + 0.03),
          top,
        ],
        0.07 * s,
        0.034 * s,
        '#6d4937',
      ),
    );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + chance(0.6);
      const out = (r: number, y: number) =>
        vec(x + Math.cos(a) * r * s, foot + y, z + Math.sin(a) * r * s);
      wood.push(
        limb(
          [out(0.15, -0.01), out(0.06, 0.03 * s), vec(x, foot + 0.13 * s, z)],
          0.014 * s,
          0.034 * s,
          '#5f4031',
          6,
          6,
        ),
      );
    }
    for (let i = 0; i < 7; i++) branch(top, s, i);
    crowns.push(
      at(
        paint(
          lump(ball(0.2 * s, 3), 0.09, 1.5).scale(1.2, 0.66, 1.2),
          '#e07f9a',
          0.1,
          '#ffd9de',
        ),
        top.x,
        top.y + 0.2 * s,
        top.z,
      ),
    );
    for (let i = 0; i < 60; i++) {
      const out = vec(chance(1, -1), chance(1, 0), chance(1, -1)).normalize();
      blossoms.push({
        at: vec(
          top.x + out.x * 0.25 * s,
          top.y + (0.2 + out.y * 0.145) * s,
          top.z + out.z * 0.25 * s,
        ),
        out,
      });
    }
  };

  const branch = (top: Vector3, s: number, i: number) => {
    const a = (i / 7) * TAU + chance(0.5);
    const reach = i % 2 ? 0.3 : 0.19;
    const end = vec(
      top.x + Math.cos(a) * reach * s,
      top.y + (0.13 + (i % 2 ? -0.02 : 0.1)) * s,
      top.z + Math.sin(a) * reach * s,
    );
    wood.push(
      limb(
        [
          vec(top.x, top.y - 0.05 * s, top.z),
          vec((top.x + end.x) / 2, top.y + 0.01 * s, (top.z + end.z) / 2),
          end,
        ],
        0.026 * s,
        0.01 * s,
        '#6d4937',
        6,
        7,
      ),
    );
    for (let w = 0; w < 3; w++) {
      const first = w === 0;
      const size = chance(0.115, 0.075) * s * (first ? 1.15 : 0.85);
      const x = end.x + (first ? 0 : chance(0.11, -0.11) * s);
      const y = end.y + (0.02 + (first ? 0 : chance(0.07, -0.03))) * s;
      const z = end.z + (first ? 0 : chance(0.11, -0.11) * s);
      crowns.push(
        at(
          paint(
            lump(ball(size, 2), 0.16, 2.2).scale(1.15, 0.72, 1.15),
            '#b84a70',
            0.15,
            '#ee93ac',
          ),
          x,
          y,
          z,
          0,
          chance(6),
        ),
      );
      for (let q = 0; q < 26; q++) {
        const out = vec(chance(1, -1), chance(1, -0.55), chance(1, -1)).normalize();
        const k = chance(1.32, 0.98) * size;
        blossoms.push({
          at: vec(x + out.x * 1.15 * k, y + out.y * 0.74 * k, z + out.z * 1.15 * k),
          out,
        });
      }
    }
  };

  tree(-0.42, -0.2, 1.12, -1);
  tree(0.4, -0.3, 0.95, 1);
  tree(0.52, 0.28, 0.66, 1);

  // Roots over the edge.
  for (let i = 0; i < 9; i++) {
    const a = chance(TAU);
    const [x, z] = [Math.sin(a), Math.cos(a)];
    const e = 0.97 / outwards(x, z);
    const long = chance(0.75, 0.3);
    wood.push(
      limb(
        [
          vec(x * e * 0.8, 0.02, z * e * 0.8),
          vec(x * e, 0.015, z * e),
          vec(x * (e + 0.05), -long * 0.4, z * (e + 0.05)),
          vec(x * (e - 0.05), -long * 0.75, z * (e - 0.02)),
          vec(x * (e + 0.02), -long, z * e),
        ],
        0.026,
        0.004,
        '#6a4a39',
        6,
        14,
      ),
    );
  }
  // A ladder against the first tree.
  for (const side of [-0.035, 0.035])
    wood.push(
      at(paint(rod(0.006, 0.006, 0.52, 6), '#c79a5e'), side - 0.2, 0.32, -0.02, -0.32),
    );
  for (let i = 0; i < 5; i++)
    wood.push(
      at(
        paint(box(0.07, 0.01, 0.012), '#c79a5e'),
        -0.2,
        0.15 + i * 0.085,
        0.033 - i * 0.028,
      ),
    );
  add(group, carve(wood), materials.land);
  add(group, carve(crowns, 1.2), materials.leaf);

  const mesh = many(group, blossom(), materials.leaf, blossoms.length);
  blossoms.forEach(({ at: spot, out }, i) => {
    put(mesh, i, (one) => {
      one.position.copy(spot);
      one.lookAt(
        spot.x + out.x + chance(0.7, -0.7),
        spot.y + out.y + 0.35 + chance(0.7, -0.7),
        spot.z + out.z + chance(0.7, -0.7),
      );
      one.scale.setScalar(chance(1.25, 0.7));
    });
    tinted(mesh, i, PETALS);
  });
  tufts(plot, 90, relief, ['#8fb85f', '#6c9848', '#a8c873']);
  drift(plot, {
    always: 26,
    colours: ['#ffc6d0', '#f7a3b5', '#fff0ee'],
    from: () => {
      const spot = blossoms[Math.floor(Math.random() * blossoms.length)]?.at ?? vec();
      return [spot.x, spot.y, spot.z];
    },
    speed: [0.16, -0.07, 0.05],
    size: 0.022,
    petals: true,
  });
}
