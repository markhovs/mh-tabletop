/** What every garden is made with: floating land, plants in numbers, and things in the air. */
import {
  BufferGeometry,
  CircleGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  type Material,
  Mesh,
  Object3D,
} from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

import type { Materials } from './materials';
import {
  at,
  type Chance,
  merge,
  outwards,
  paint,
  rod,
  step,
  TAU,
  vec,
  wave,
} from './sculpt';

/** Moves something, `seconds` after the start and `passed` after the last time. */
export type Tick = (seconds: number, passed: number) => void;

/** One garden as it is made. */
export interface Plot {
  group: Group;
  /** Where its middle is on the island, which also makes it unlike the others. */
  x: number;
  z: number;
  chance: Chance;
  materials: Materials;
  tick(what: Tick): void;
  /** What it does when it gives something. */
  give(what: () => void): void;
}

export const add = (
  group: Group,
  shape: BufferGeometry,
  material: Material,
  casts = true,
): Mesh => {
  const mesh = new Mesh(shape, material);
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
};

export const many = (
  group: Group,
  shape: BufferGeometry,
  material: Material,
  count: number,
  casts = false,
): InstancedMesh => {
  const mesh = new InstancedMesh(shape, material, count);
  mesh.castShadow = casts;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  return mesh;
};

const place = new Object3D();
const tint = new Color();

/** Puts one of many somewhere; `how` starts from no turn and full size. */
export function put(mesh: InstancedMesh, i: number, how: (one: Object3D) => void) {
  place.position.set(0, 0, 0);
  place.rotation.set(0, 0, 0, 'XYZ');
  place.scale.setScalar(1);
  how(place);
  place.updateMatrix();
  mesh.setMatrixAt(i, place.matrix);
}

export const tinted = (mesh: InstancedMesh, i: number, colours: readonly string[]) =>
  mesh.setColorAt(i, tint.set(colours[i % colours.length] ?? '#fff'));

/** Places between two distances from the middle, `gap` apart, and none where the number lies. */
export function spread(
  chance: Chance,
  count: number,
  from: number,
  to: number,
  gap = 0,
): [x: number, z: number][] {
  const found: [number, number][] = [];
  for (let i = 0; i < count * 40 && found.length < count; i++) {
    const [x, z] = [chance(1, -1), chance(1, -1)];
    const d = outwards(x, z);
    if (d <= from || d >= to || !isClear(x, z)) continue;
    if (found.every(([a, b]) => Math.hypot(a - x, b - z) > gap)) found.push([x, z]);
  }
  return found;
}

/** Nothing tall grows where the number lies. */
export const isClear = (x: number, z: number) => Math.hypot(x, z - 0.4) > 0.34;

type Relief = (x: number, z: number) => number;
type Rock = readonly [string, string, string];

const PATH = new Color('#d9c59a');
const FINE = 26;

/**
 * A tile of floating land: a top with its own hills and colours, a path along
 * its edge, and rock that tapers away below.
 */
export function land(
  { group, materials, x: shiftX, z: shiftZ }: Plot,
  relief: Relief,
  colourAt: (colour: Color, x: number, z: number) => void,
  rock: Rock = ['#8b6f5c', '#a88b70', '#6d5749'],
) {
  add(group, ground(relief, colourAt), materials.land);
  add(group, underneath(shiftX, shiftZ, rock), materials.land);
}

function ground(
  relief: Relief,
  colourAt: (colour: Color, x: number, z: number) => void,
): BufferGeometry {
  const points: number[] = [];
  const colours: number[] = [];
  const colour = new Color();
  // A point in one of six triangles, `r` from the middle and `f` along the rim.
  const point = (triangle: number, r: number, f: number) => {
    const a = (triangle * Math.PI) / 3;
    const b = a + Math.PI / 3;
    const x = (Math.sin(a) * (1 - f) + Math.sin(b) * f) * r;
    const z = (Math.cos(a) * (1 - f) + Math.cos(b) * f) * r;
    const d = outwards(x, z);
    const inner = step(0.94, 0.76, d);
    points.push(x, relief(x, z) * inner + (1 - inner) * 0.012 * wave(x * 2, z * 2), z);
    colourAt(colour, x, z);
    colour
      .lerp(PATH, step(0.79, 0.88, d + 0.03 * wave(x * 5, z * 5)))
      .multiplyScalar(0.95 + 0.09 * wave(x * 6, z * 6));
    colours.push(colour.r, colour.g, colour.b);
  };
  for (let i = 0; i < 6; i++) {
    for (let ring = 0; ring < FINE; ring++) {
      const [near, far] = [ring / FINE, (ring + 1) / FINE];
      for (let j = 0; j <= ring; j++) {
        point(i, far, j / (ring + 1));
        point(i, far, (j + 1) / (ring + 1));
        point(i, near, ring === 0 ? 0 : j / ring);
        if (j === ring) continue;
        point(i, near, j / ring);
        point(i, far, (j + 1) / (ring + 1));
        point(i, near, (j + 1) / ring);
      }
    }
  }
  return toCreasedNormals(shapeOf(points, colours), 1.3);
}

function underneath(shiftX: number, shiftZ: number, rock: Rock): BufferGeometry {
  const [around, layers] = [42, 10];
  const points: number[] = [];
  const colours: number[] = [];
  const colour = new Color();
  const ring = (layer: number, i: number) => {
    const a = ((i % around) / around) * TAU;
    const [x, z] = [Math.sin(a), Math.cos(a)];
    const k = layer / layers;
    const rough =
      0.8 +
      0.2 * Math.sin(a * 5 + layer * 1.9 + shiftX) * Math.cos(a * 3 - layer) +
      0.1 * Math.sin(a * 13 + layer * 3);
    const r = (layer < 2 ? 1 - layer * 0.05 : (1 - k ** 1.25) * rough) / outwards(x, z);
    const deep =
      layer === 0
        ? -0.004
        : -0.1 -
          1.55 * k ** 1.25 * (0.82 + 0.3 * Math.sin(a * 2 + shiftX * 3 + shiftZ)) -
          (layer % 2) * 0.03;
    return [x * r, deep, z * r];
  };
  const CORNERS = [
    [0, 0],
    [1, 0],
    [0, 1],
    [0, 1],
    [1, 0],
    [1, 1],
  ] as const;
  for (let layer = 0; layer < layers; layer++) {
    colour
      .set(rock[(layer === 0 ? 1 : layer % 3) as 0 | 1 | 2])
      .multiplyScalar(1.05 - layer * 0.045);
    for (let i = 0; i < around; i++) {
      for (const [down, on] of CORNERS) {
        points.push(...ring(layer + down, i + on));
        colours.push(colour.r, colour.g, colour.b);
      }
    }
  }
  return toCreasedNormals(shapeOf(points, colours), 0.55);
}

/** A shape from loose triangles. */
export function shapeOf(points: number[], colours: number[]): BufferGeometry {
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(points, 3));
  shape.setAttribute('color', new Float32BufferAttribute(colours, 3));
  shape.computeVertexNormals();
  return shape;
}

/** Tufts of grass. */
export function tufts(
  { group, chance, materials }: Plot,
  count: number,
  relief: Relief,
  colours: readonly string[],
  tall = 1,
) {
  const blades = [-0.4, 0, 0.4].map((a) =>
    at(rod(0.001, 0.008, 0.09, 3), a * 0.03, 0.045, 0, 0, a * 4, -a * 0.7).toNonIndexed(),
  );
  const mesh = many(group, paint(merge(blades), '#ffffff'), materials.leaf, count);
  const places = spread(chance, count, 0, 0.8);
  places.forEach(([x, z], i) => {
    put(mesh, i, (one) => {
      one.position.set(x, relief(x, z) - 0.005, z);
      one.rotation.y = chance(6);
      one.scale.setScalar(chance(1.3, 0.6) * tall);
    });
    tinted(mesh, i, colours);
  });
  mesh.count = places.length;
}

export interface Air {
  /** How many are always there. */
  always: number;
  colours: readonly string[];
  /** Where one starts. */
  from(): readonly [number, number, number];
  speed: readonly [number, number, number];
  size: number;
  /** Petals fall flat and flutter; the rest are small bright seeds. */
  petals?: boolean;
  material?: 'leaf' | 'amber';
}

/** How many more fly up when a garden gives something. */
const BURST = 40;

/** Petals, seeds and sparks: a few always, many when the garden gives something. */
export function drift(
  { group, materials, tick, give }: Plot,
  { always, colours, from, speed, size, petals = false, material = 'leaf' }: Air,
) {
  const shape = petals ? new CircleGeometry(size, 5) : new IcosahedronGeometry(size, 0);
  const count = always + BURST;
  const mesh = many(group, paint(shape, '#ffffff'), materials[material], count);
  const all = Array.from({ length: count }, (_, i) => {
    tinted(mesh, i, colours);
    const stays = i < always;
    return {
      stays,
      /** From 0 to 1, and gone. */
      life: stays ? Math.random() : 1,
      lasts: 3 + Math.random() * 4,
      at: vec(...from()),
      speed: vec(...speed),
    };
  });
  const start = (one: (typeof all)[number], burst: boolean) => {
    const wild = burst ? 0.5 : 0.08;
    one.at.set(...from());
    one.life = 0;
    one.lasts = burst ? 1.3 + Math.random() * 1.6 : 4 + Math.random() * 4;
    one.speed.set(
      speed[0] + (Math.random() - 0.5) * wild,
      speed[1] + (burst ? 0.35 * Math.random() + 0.1 : 0),
      speed[2] + (Math.random() - 0.5) * wild,
    );
  };
  give(() => {
    for (const one of all) if (!one.stays) start(one, true);
  });
  tick((seconds, passed) => {
    all.forEach((one, i) => {
      if (one.life < 1) {
        one.life += passed / one.lasts;
        one.at.addScaledVector(one.speed, passed);
        if (petals && !one.stays) one.speed.y -= passed * 0.22;
        if (one.life >= 1 && one.stays) start(one, false);
      }
      put(mesh, i, (it) => {
        it.position.copy(one.at);
        it.rotation.set(seconds * 1.3 + i, seconds + i * 2, i);
        it.scale.setScalar(one.life < 1 ? Math.sin(one.life * Math.PI) ** 0.4 : 0);
      });
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
}

/** A plot to fill, whose middle is at `x` and `z`. */
export const newGroup = (x: number, z: number): Group => {
  const group = new Group();
  group.position.set(x, 0, z);
  return group;
};
