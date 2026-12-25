import {
  type BufferGeometry,
  CircleGeometry,
  Color,
  Group,
  Shape,
  ShapeGeometry,
  TorusGeometry,
} from 'three';

import { add, drift, land, type Plot, spread, tufts } from '../garden';
import {
  at,
  ball,
  carve,
  limb,
  lump,
  merge,
  paint,
  step,
  TAU,
  vec,
  wave,
} from '../sculpt';

const PALE = new Color('#cfe0b0');

/** The bands of a moth's wing, from the outside in. */
const BANDS = [
  [0.165, '#c98055'],
  [0.135, '#ffe9c4'],
  [0.1, '#f0b184'],
  [0.05, '#fff0d2'],
  [-1, '#c98a78'],
] as const;

/** One wing with its eye spots; `side` is 1 or -1. */
function wing(side: 1 | -1): BufferGeometry {
  const outline = new Shape();
  outline.moveTo(0, 0.01);
  outline.bezierCurveTo(0.03, 0.1, 0.16, 0.15, 0.19, 0.09);
  outline.bezierCurveTo(0.2, 0.03, 0.12, 0.005, 0.1, -0.005);
  outline.bezierCurveTo(0.15, -0.05, 0.11, -0.13, 0.06, -0.11);
  outline.bezierCurveTo(0.02, -0.09, 0.005, -0.04, 0, -0.01);
  const flat = paint(new ShapeGeometry(outline, 10).rotateX(-Math.PI / 2), '#fff2d8');
  const [points, colours] = [flat.getAttribute('position'), flat.getAttribute('color')];
  const colour = new Color();
  for (let i = 0; i < points.count; i++) {
    const r = Math.hypot(points.getX(i), points.getZ(i));
    colour.set(BANDS.find(([from]) => r > from)?.[1] ?? '#fff2d8');
    colours.setXYZ(i, colour.r, colour.g, colour.b);
  }
  const spot = (r: number, sides: number, hue: string, x: number, y: number, z: number) =>
    at(paint(new CircleGeometry(r, sides).rotateX(-Math.PI / 2), hue), x, y, z);
  return merge([
    flat,
    spot(0.026, 14, '#4a3560', 0.118, 0.003, 0.062),
    spot(0.014, 12, '#9fe0e8', 0.118, 0.005, 0.062),
    spot(0.015, 12, '#4a3560', 0.088, 0.003, -0.062),
  ]).scale(side, 1, 1);
}

const body = (): BufferGeometry =>
  merge([
    paint(ball(0.022, 2).scale(0.8, 0.8, 2.3), '#f3e3c6', 0, '#fffaf0'),
    at(paint(ball(0.02, 2), '#fff6e6'), 0, 0.004, -0.05),
    ...[-1, 1].map((side) =>
      limb(
        [
          vec(side * 0.006, 0.01, -0.06),
          vec(side * 0.02, 0.03, -0.09),
          vec(side * 0.04, 0.03, -0.115),
        ],
        0.0035,
        0.002,
        '#a77b5a',
        5,
        6,
      ),
    ),
  ]);

const MOTHS = 3;

/** Soft grass, cocoons on tall stalks, and big gentle moths. */
export function meadow(plot: Plot) {
  const { group, chance, materials, tick, z: shift } = plot;
  const relief = (x: number, z: number) =>
    0.07 + 0.06 * wave(x * 0.8, z * 0.8, shift + 1);
  land(plot, relief, (colour, x, z) =>
    colour.set('#9fc58a').lerp(PALE, step(-0.2, 0.5, wave(x * 1.3, z * 1.3, 4))),
  );
  tufts(plot, 420, relief, ['#b7d79a', '#8fbd82', '#d5e6b8', '#a4cda0'], 1.15);

  const stalks: BufferGeometry[] = [];
  const silk: BufferGeometry[] = [];
  spread(chance, 8, 0.15, 0.74, 0.3).forEach(([x, z], i) => {
    const high = chance(0.62, 0.4);
    const a = chance(TAU);
    const [dx, dz] = [Math.cos(a) * 0.13, Math.sin(a) * 0.13];
    const foot = relief(x, z) - 0.02;
    stalks.push(
      limb(
        [
          vec(x, foot, z),
          vec(x - dx * 0.2, foot + high * 0.6, z - dz * 0.2),
          vec(x + dx * 0.4, foot + high, z + dz * 0.4),
          vec(x + dx, foot + high * 0.93, z + dz),
        ],
        0.015,
        0.006,
        '#7fa06a',
        6,
        12,
      ),
    );
    for (const leaf of [0, 1])
      stalks.push(
        at(
          paint(ball(0.05, 1).scale(1.5, 0.12, 0.55), '#8fb87a'),
          x + (leaf ? 0.045 : -0.045),
          foot + high * (0.3 + leaf * 0.18),
          z,
          0,
          leaf * 2.4,
          leaf ? 0.5 : -0.5,
        ),
      );
    const s = i % 3 ? 1 : 1.3;
    const hangs = foot + high * 0.93 - 0.105 * s;
    silk.push(
      at(
        paint(ball(0.062, 3).scale(0.8, 1.5, 0.8), '#e6dcc6', 0.06, '#fffaf0'),
        x + dx,
        hangs,
        z + dz,
        0,
        0,
        0,
        s,
      ),
    );
    for (const thread of [-0.035, 0, 0.035])
      silk.push(
        at(
          paint(
            new TorusGeometry(0.047 * s, 0.0035, 5, 18).rotateX(Math.PI / 2 + 0.3),
            '#d9c9a8',
          ),
          x + dx,
          hangs + thread * s,
          z + dz,
        ),
      );
  });
  for (let i = 0; i < 9; i++) {
    const [x, z] = spread(chance, 1, 0.1, 0.76)[0] ?? [0, 0];
    stalks.push(
      at(
        paint(lump(ball(chance(0.05, 0.03), 2), 0.1, 3), '#8fbf83', 0, '#c4deab'),
        x,
        relief(x, z) + 0.01,
        z,
      ),
    );
  }
  add(group, carve(stalks), materials.land);
  add(group, carve(silk, 1.2), materials.silk);

  const parts = { right: wing(1), left: wing(-1), body: body() };
  for (let i = 0; i < MOTHS; i++) {
    const moth = new Group();
    const right = add(moth, parts.right, materials.wing, false);
    const left = add(moth, parts.left, materials.wing, false);
    const middle = add(moth, parts.body, materials.silk, false);
    for (const part of [right, left, middle]) part.receiveShadow = false;
    group.add(moth);
    const start = (i / MOTHS) * TAU + chance(0.8);
    const r = chance(0.62, 0.3);
    const speed = chance(0.32, 0.18) * (i % 2 ? 1 : -1);
    const high = chance(0.78, 0.42);
    moth.scale.setScalar(chance(1.75, 1.35));
    tick((seconds) => {
      const a = start + seconds * speed;
      moth.position.set(
        Math.cos(a) * r,
        high + Math.sin(seconds * 0.9 + i * 2) * 0.06,
        Math.sin(a) * r,
      );
      moth.rotation.set(-0.18, -a + (speed > 0 ? Math.PI : 0), 0, 'YXZ');
      const beat = Math.sin(seconds * 3.2 + i * 2) * 0.55 + 0.28;
      right.rotation.z = beat;
      left.rotation.z = -beat;
    });
  }
  drift(plot, {
    always: 12,
    colours: ['#fffbe8', '#f3ecd0'],
    from: () => [Math.random() * 1.6 - 0.8, 0.15, Math.random() * 1.6 - 0.8],
    speed: [0.02, 0.05, 0.02],
    size: 0.009,
  });
}
