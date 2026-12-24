import { type BufferGeometry, Color, SphereGeometry } from 'three';

import { add, drift, land, many, type Plot, put, tufts } from '../garden';
import { at, ball, box, carve, lump, paint, rod, slab, step, wave } from '../sculpt';

const MOSS = new Color('#94a355');

/** Each layer of rock: where, how wide and how high, and its colours. */
const LAYERS = [
  { x: -0.06, z: -0.24, r: 0.58, high: 0.17, colour: '#b0793b', top: '#d9a65a' },
  { x: -0.12, z: -0.29, r: 0.47, high: 0.19, colour: '#cf9a4e', top: '#e6bd74' },
  { x: -0.17, z: -0.33, r: 0.35, high: 0.2, colour: '#a86f36', top: '#cf9650' },
  { x: -0.24, z: -0.36, r: 0.22, high: 0.17, colour: '#d8a85c', top: '#efcb84' },
];
/** Where amber drips from the rock. */
const DRIPS = [
  [0.32, 0.36, 0.19],
  [-0.02, 0.5, 0.13],
  [-0.42, 0.36, 0.14],
  [0.12, 0.66, 0.02],
] as const;

/** Layered golden rock with glowing veins, ladders and a small crane. */
export function cliffs(plot: Plot) {
  const { group, chance, materials, tick } = plot;
  const relief = (x: number, z: number) => 0.06 + 0.04 * wave(x, z, 3);
  land(
    plot,
    relief,
    (colour, x, z) =>
      colour.set('#c08a46').lerp(MOSS, step(0.1, 0.5, wave(x, z, 5)) * 0.6),
    ['#a4753f', '#c99751', '#805a35'],
  );

  const rock: BufferGeometry[] = [];
  const amber: BufferGeometry[] = [];
  let height = 0.04;
  for (const { x, z, r, high, colour, top } of LAYERS) {
    rock.push(at(slab(chance, r, high, colour, top), x, height, z));
    rock.push(
      at(
        slab(chance, r * 1.015, high * 0.2, '#7d5229', '#8d5f30', { bevel: 0.008 }),
        x,
        height + high * 0.42,
        z,
      ),
    );
    for (let i = 0; i < 6; i++) {
      const a = chance(2.6, 0.1);
      const vein = lump(ball(chance(0.058, 0.026), 2), 0.1, 5);
      amber.push(
        at(
          paint(vein.scale(1, chance(2.1, 1.3), 0.7), '#d9690c', 0.1, '#ff9d1f'),
          x + Math.cos(a) * r,
          height + high * chance(0.75, 0.3),
          z + Math.sin(a) * r,
        ),
      );
    }
    height += high;
  }
  for (const [x, z, s] of [
    [0.62, 0.1, 0.09],
    [-0.62, 0.2, 0.1],
    [0.55, -0.42, 0.12],
    [-0.45, 0.5, 0.06],
  ] as const)
    rock.push(
      at(paint(lump(ball(s, 1), 0.16, 3), '#a8743a', 0.1, '#dcae66'), x, 0.08, z),
    );
  for (const [x, z, s] of [
    [0.5, 0.02, 0.05],
    [-0.52, 0.32, 0.045],
    [0.38, 0.16, 0.035],
  ] as const)
    amber.push(at(paint(lump(ball(s, 1), 0.2, 4), '#d9690c', 0, '#ff9d1f'), x, 0.1, z));

  const wood = (shape: BufferGeometry, ...where: number[]) =>
    rock.push(at(paint(shape, '#8a5c38'), ...where));
  const ladder = (x: number, y: number, z: number, long: number, lean: number) => {
    for (const side of [-0.036, 0.036])
      wood(rod(0.007, 0.007, long, 6), x + side, y + long / 2, z, lean);
    for (let i = 1; i < long / 0.055; i++) {
      const up = i * 0.055;
      wood(box(0.075, 0.009, 0.01), x, y + up, z + Math.sin(lean) * (up - long / 2));
    }
  };
  ladder(0.1, 0.04, 0.37, 0.27, -0.2);
  ladder(-0.12, 0.22, 0.21, 0.28, -0.18);

  // The crane: a post, an arm with its stay, a rope and a basket of amber.
  wood(rod(0.016, 0.02, 0.42, 8), 0.14, 0.6, -0.24);
  wood(rod(0.012, 0.012, 0.52, 8), 0.3, 0.77, -0.17, 0, -0.42, -1.32);
  wood(rod(0.01, 0.01, 0.26, 8), 0.2, 0.67, -0.21, 0, -0.42, -0.75);
  rock.push(at(paint(rod(0.003, 0.003, 0.4, 4), '#e8d9b8'), 0.51, 0.63, -0.07));
  wood(rod(0.045, 0.034, 0.07, 9), 0.51, 0.41, -0.07);
  amber.push(at(paint(ball(0.034, 1), '#f5a62d', 0, '#ffd06a'), 0.51, 0.45, -0.07));

  add(group, carve(rock, 0.6), materials.land);
  add(group, carve(amber, 0.5), materials.amber);

  const drop = paint(new SphereGeometry(0.017, 10, 8).scale(1, 1.6, 1), '#ff8a14');
  const drops = many(group, drop, materials.amber, DRIPS.length);
  tick((seconds) => {
    DRIPS.forEach(([x, y, z], i) => {
      // It swells for most of the time, then falls.
      const k = (seconds * 0.16 + i * 0.29) % 1;
      const fall = Math.max(0, (k - 0.72) / 0.28);
      put(drops, i, (one) => {
        one.position.set(
          x,
          y - 0.04 * Math.min(1, k / 0.72) - fall * fall * (y - 0.06),
          z,
        );
        one.scale.setScalar(fall > 0.96 ? 0 : Math.min(1, k * 2.2));
      });
    });
    drops.instanceMatrix.needsUpdate = true;
  });
  tufts(plot, 26, relief, ['#b9a552', '#97a04e']);
  drift(plot, {
    always: 0,
    colours: ['#ffc24d', '#ff9d2e', '#ffe09a'],
    from: () => [Math.random() * 0.9 - 0.5, 0.5, 0.1],
    speed: [0, 0.3, 0.15],
    size: 0.016,
    material: 'amber',
  });
}
