import { type BufferGeometry, CircleGeometry, Color, Mesh, PlaneGeometry } from 'three';

import { add, drift, land, many, type Plot, put, spread } from '../garden';
import {
  at,
  ball,
  carve,
  lump,
  merge,
  outwards,
  paint,
  rod,
  slab,
  step,
  TAU,
  wave,
} from '../sculpt';

const STRAW = new Color('#c7a75a');
const [MIDDLE_X, MIDDLE_Z] = [-0.12, -0.34];
/** Each step: how wide, where it starts, and how high it is. */
const STEPS = [
  { r: 0.62, y: 0.03, high: 0.13 },
  { r: 0.45, y: 0.16, high: 0.14 },
  { r: 0.27, y: 0.3, high: 0.15 },
];
/** The way the water runs down. */
const STREAM = 0.95;
/** The flowers look into the sun. */
const SUNWARDS = Math.atan2(-10, 6.5) + 0.5;
const PETALS = 15;

const around = (a: number, r: number): [x: number, z: number] => [
  MIDDLE_X + Math.cos(a) * r,
  MIDDLE_Z + Math.sin(a) * r,
];

/** Curved steps of giant sunflowers, with water running down between them. */
export function terraces(plot: Plot) {
  const { group, chance, materials, tick } = plot;
  land(
    plot,
    () => 0.035,
    (colour, x, z) => colour.set('#a3b054').lerp(STRAW, step(0, 0.5, wave(x, z, 1))),
  );

  const rock: BufferGeometry[] = [];
  const plants: { x: number; y: number; z: number; tall: number }[] = [];
  STEPS.forEach(({ r, y, high }, i) => {
    rock.push(
      at(
        slab(chance, r, high, '#a98658', '#8f9c4a', {
          sides: 28,
          rough: 0.035,
          bevel: 0.014,
        }),
        MIDDLE_X,
        y,
        MIDDLE_Z,
      ),
    );
    const stones = Math.floor(r * 46);
    for (let q = 0; q < stones; q++) {
      const a = (q / stones) * TAU;
      const [x, z] = around(a, r * 0.985);
      rock.push(
        at(
          paint(
            lump(ball(0.032, 1), 0.12, 5).scale(1.15, 0.72, 0.8),
            q % 3 ? '#cdb488' : '#b89a6c',
          ),
          x,
          y + high - 0.022,
          z,
          0,
          -a + 1.57,
        ),
      );
      if (q % 2 === 0) continue;
      const [low, deep] = around(a + 0.1, r * 0.985);
      rock.push(
        at(
          paint(lump(ball(0.034, 1), 0.12, 4).scale(1.1, 0.8, 0.7), '#bfa274'),
          low,
          y + high * 0.4,
          deep,
          0,
          -a + 1.57,
        ),
      );
    }
    const isTop = i === STEPS.length - 1;
    const middle = (r + (STEPS[i + 1]?.r ?? 0)) / 2;
    const flowers = isTop ? 5 : Math.floor(middle * 21);
    for (let q = 0; q < flowers; q++) {
      const a = (q / flowers) * TAU + i * 0.4;
      const fromStream = Math.atan2(Math.sin(a - STREAM), Math.cos(a - STREAM));
      if (!isTop && Math.abs(fromStream) < 0.3) continue;
      const [x, z] = around(a, isTop ? 0.13 : middle);
      if (outwards(x, z) < 0.84)
        plants.push({ x, y: y + high - 0.005, z, tall: chance(0.3, 0.22) });
    }
  });
  for (const [x, z] of spread(chance, 7, 0.5, 0.78, 0.17))
    if (Math.hypot(x - MIDDLE_X, z - MIDDLE_Z) > 0.7)
      plants.push({ x, y: 0.035, z, tall: chance(0.27, 0.2) });
  add(group, carve(rock, 0.7), materials.land);

  const water: BufferGeometry[] = [];
  STEPS.forEach(({ r, y, high }, i) => {
    const inner = STEPS[i + 1]?.r ?? 0.04;
    const [x, z] = around(STREAM, (r + inner) / 2);
    water.push(
      at(
        new PlaneGeometry(r - inner + 0.01, 0.075).rotateX(-Math.PI / 2),
        x,
        y + high + 0.006,
        z,
        0,
        -STREAM,
      ),
    );
    const drop = high + 0.02;
    const fall = new Mesh(
      new PlaneGeometry(0.075, drop, 1, 6).translate(0, -drop / 2, 0),
      materials.fall,
    );
    const [edgeX, edgeZ] = around(STREAM, r + 0.008);
    fall.scale.z = 0.16;
    fall.position.set(edgeX, y + high + 0.006, edgeZ);
    fall.rotation.y = Math.PI / 2 - STREAM;
    group.add(fall);
  });
  const [poolX, poolZ] = around(STREAM, 0.72);
  water.push(
    new CircleGeometry(0.1, 24)
      .scale(1.2, 0.8, 1)
      .rotateX(-Math.PI / 2)
      .translate(poolX, 0.05, poolZ),
  );
  add(group, merge(water), materials.water, false);

  const stalk = carve([
    paint(rod(0.008, 0.012, 1, 7).translate(0, 0.5, 0), '#6f8f3f'),
    ...[-1, 1].map((side) =>
      at(
        paint(ball(0.12, 1).scale(1, 0.14, 0.5), '#86a84a', 0, '#9dbb58'),
        side * 0.1,
        0.42 + side * 0.1,
        0,
        0,
        side * 0.4,
        side * 0.5,
      ),
    ),
  ]);
  const flower = carve([
    ...Array.from({ length: PETALS }, (_, i) => {
      const a = (i / PETALS) * TAU;
      return at(
        paint(ball(0.026, 1).scale(0.62, 1.35, 0.22), i % 2 ? '#ffc62e' : '#f7aa1c'),
        Math.sin(a) * 0.06,
        Math.cos(a) * 0.06,
        0,
        0,
        0,
        -a,
      );
    }),
    at(paint(rod(0.042, 0.036, 0.022, 16), '#6b3f1f'), 0, 0, 0.006, Math.PI / 2),
    at(paint(rod(0.022, 0.022, 0.026, 12), '#8f5a2a'), 0, 0, 0.008, Math.PI / 2),
  ]);
  const stalks = many(group, stalk, materials.land, plants.length, true);
  const heads = many(group, flower, materials.land, plants.length, true);
  plants.forEach(({ x, y, z, tall }, i) => {
    put(stalks, i, (one) => {
      one.position.set(x, y, z);
      one.rotation.y = i;
      one.scale.set(0.8, tall, 0.8);
    });
  });
  tick((seconds) => {
    plants.forEach(({ x, y, z, tall }, i) => {
      put(heads, i, (one) => {
        one.position.set(x, y + tall, z);
        one.rotation.set(
          Math.sin(seconds * 0.8 + x * 3) * 0.07 - 0.5,
          SUNWARDS + Math.sin(seconds * 0.5 + x * 2 + z) * 0.12,
          0,
          'YXZ',
        );
        one.scale.setScalar(1.2);
      });
    });
    heads.instanceMatrix.needsUpdate = true;
  });
  drift(plot, {
    always: 0,
    colours: ['#ffd24a', '#fff0b0'],
    from: () => {
      const plant = plants[Math.floor(Math.random() * plants.length)];
      return plant === undefined ? [0, 0, 0] : [plant.x, plant.y + plant.tall, plant.z];
    },
    speed: [0.05, 0.25, 0.05],
    size: 0.014,
  });
}
