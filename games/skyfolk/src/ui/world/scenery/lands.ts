/** Great islands far away on every side: mountains, towns, gates of rock and crystals. */
import {
  type BufferGeometry,
  CircleGeometry,
  Color,
  CylinderGeometry,
  Group,
  type Material,
} from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

import { shapeOf } from '../garden';
import type { Materials } from '../materials';
import { LAMP } from '../pieces';
import {
  at,
  box,
  type Chance,
  chanceFrom,
  limb,
  lump,
  merge,
  paint,
  rod,
  TAU,
  vec,
} from '../sculpt';
import { add, dye, join } from './shapes';
import { sheet, type Waters } from './water';

type Kind = 'mountain' | 'town' | 'gate' | 'crystals';

/**
 * Which one, the way there from behind you, how far and how high it is, and how
 * large. Any first few of them already lie on every side.
 */
const LANDS: readonly {
  kind: Kind;
  turn: number;
  far: number;
  y: number;
  size: number;
}[] = [
  // The only one you see while you play.
  { kind: 'town', turn: 2.17, far: 14.9, y: -4.2, size: 1.15 },
  { kind: 'mountain', turn: 2.95, far: 58, y: -5, size: 13 },
  { kind: 'crystals', turn: -2.62, far: 47, y: -2.5, size: 5 },
  { kind: 'mountain', turn: -1.1, far: 70, y: -4, size: 12 },
  { kind: 'crystals', turn: 0.8, far: 58, y: -3, size: 6 },
  { kind: 'town', turn: -0.1, far: 48, y: -3, size: 6 },
  { kind: 'gate', turn: 1.75, far: 50, y: -3, size: 6 },
  { kind: 'town', turn: -1.85, far: 40, y: -2.8, size: 5.4 },
  { kind: 'gate', turn: 2.35, far: 44, y: -3.4, size: 5.5 },
  { kind: 'gate', turn: -3, far: 82, y: -5, size: 11 },
];

const GRASS = '#86ad58';
const ROCK = ['#8b6f6c', '#a58878', '#6d5560'] as const;
const PINES = ['#4f8a5a', '#6aa564', '#3f7550'] as const;
const BLOSSOM = ['#f7a8c4', '#ffd0dc', '#ee86ae'] as const;
const ROOFS = ['#c4563f', '#4f78b8', '#b0503f', '#d08a3a'] as const;
const pick = <T>(from: readonly [T, ...T[]], i: number): T =>
  from[i % from.length] ?? from[0];

/** What an island is made of, before it becomes a few shapes. */
interface Parts {
  chance: Chance;
  land: BufferGeometry[];
  leaf: BufferGeometry[];
  piece: BufferGeometry[];
  crystal: BufferGeometry[];
}

/** A lump of floating rock with a green top, one wide and `deep` below. */
function crag(deep: number, turn: number): BufferGeometry {
  const [around, up, down] = [30, 5, 9];
  const points: number[] = [];
  const colours: number[] = [];
  const colour = new Color();
  const point = (layer: number, i: number) => {
    const a = ((i % around) / around) * TAU;
    const rim =
      1 +
      0.16 * Math.sin(a * 2 + turn) +
      0.09 * Math.sin(a * 5 + turn * 2) +
      0.05 * Math.sin(a * 9 + turn);
    if (layer < 0) {
      const k = (layer + up) / up;
      const y = 0.1 * (1 - k * k) + 0.02 * Math.sin(a * 4 + k * 5);
      return [Math.sin(a) * rim * k, y, Math.cos(a) * rim * k];
    }
    const k = layer / down;
    const rough =
      0.85 + 0.22 * Math.sin(a * 4 + layer * 1.7 + turn) * Math.cos(a * 3 - layer);
    const r = rim * (layer === 0 ? 1 : (1 - k ** 1.1) * rough * 0.97);
    const y = -deep * k ** 1.2 * (0.85 + 0.3 * Math.sin(a * 2 + turn));
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  const CORNERS = [
    [0, 0],
    [1, 0],
    [0, 1],
    [0, 1],
    [1, 0],
    [1, 1],
  ] as const;
  for (let layer = -up; layer < down; layer++) {
    if (layer < 0) colour.set(GRASS).multiplyScalar(0.92 + 0.05 * (layer + up));
    else
      colour
        .set(layer === 0 ? '#7f8a4c' : pick(ROCK, layer))
        .multiplyScalar(1.05 - layer * 0.04);
    for (let i = 0; i < around; i++)
      for (const [below, on] of CORNERS) {
        points.push(...point(layer + below, i + on));
        colours.push(colour.r, colour.g, colour.b);
      }
  }
  return toCreasedNormals(shapeOf(points, colours), 0.6);
}

const [SNOW, STONE, SLOPE] = ['#fff6f2', '#97868f', '#6f9458'].map((c) => new Color(c));

/** A mountain with snow on it, at `x` and `z`, `r` wide and `h` high. */
function mountain(x: number, z: number, r: number, h: number, turn: number) {
  const shape = new CylinderGeometry(r * 0.05, r, h, 34, 24);
  const points = shape.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const a = Math.atan2(points.getZ(i), points.getX(i));
    const k = 0.5 + points.getY(i) / h;
    const w =
      1 +
      0.3 * Math.sin(a * 3 + turn + k * 2) * (1 - k * 0.6) +
      0.14 * Math.sin(a * 7 + k * 9 + turn);
    points.setXYZ(
      i,
      points.getX(i) * w + k * 0.1 * r,
      points.getY(i) + h / 2,
      points.getZ(i) * w,
    );
  }
  const painted = paint(shape, '#8d7a7c');
  const last = new Color();
  dye(painted, (px, py, pz) => {
    const edge =
      Math.sin((px * 9) / r + turn) * 0.05 +
      Math.sin((px * 31) / r + (pz * 23) / r) * 0.05;
    const high = py / h + edge;
    return last.copy((high > 0.66 ? SNOW : high > 0.3 ? STONE : SLOPE) ?? last);
  });
  return at(painted, x, -0.02, z);
}

function pine({ land, leaf }: Parts, x: number, z: number, h: number) {
  land.push(at(paint(rod(0.008, 0.014, h, 5), '#6a4636'), x, h / 2, z));
  for (const [i, y] of [0.45, 0.72, 0.95].entries())
    leaf.push(
      at(
        paint(
          lump(rod(0, h * (0.34 - i * 0.08), h * 0.46, 7), 0.08, 6),
          pick(PINES, i + Math.abs(Math.round(x * 90))),
        ),
        x,
        h * y + 0.02,
        z,
      ),
    );
}

function forest(parts: Parts, count: number, from: number, to: number) {
  const { chance } = parts;
  for (let i = 0; i < count; i++) {
    const [a, d] = [chance(TAU), chance(to, from)];
    pine(parts, Math.sin(a) * d, Math.cos(a) * d, chance(0.2, 0.11));
  }
}

/** A crown of blossom around a point. */
function blossom({ chance, leaf }: Parts, x: number, y: number, r: number) {
  const count = Math.round(70 + r * 300);
  for (let i = 0; i < count; i++) {
    const [up, a] = [chance(1, -0.75), chance(TAU)];
    const [flat, d] = [Math.sqrt(1 - up * up), r * chance(1.05, 0.72)];
    leaf.push(
      at(
        paint(new CircleGeometry(r * 0.24, 5), pick(BLOSSOM, i)),
        x + flat * Math.cos(a) * d,
        y + up * d * 0.72,
        flat * Math.sin(a) * d,
        chance(3),
        chance(6),
        chance(3),
      ),
    );
  }
}

function house(
  { piece }: Parts,
  x: number,
  z: number,
  s: number,
  roof: string,
  a: number,
) {
  piece.push(
    at(paint(box(0.1, 0.09, 0.08), '#f4e6cf'), x, 0.06 * s, z, 0, a, 0, s),
    at(paint(rod(0, 0.085, 0.08, 4), roof), x, 0.145 * s, z, 0, a + 0.78, 0, s),
    at(
      paint(box(0.025, 0.03, 0.012), LAMP),
      x + Math.sin(a) * 0.042 * s,
      0.06 * s,
      z + Math.cos(a) * 0.042 * s,
      0,
      a,
      0,
      s,
    ),
  );
}

/** What stands on each kind of island, and how deep its rock goes. */
const KINDS: Record<Kind, { deep: number; turn: number; fill(parts: Parts): void }> = {
  mountain: {
    deep: 1.5,
    turn: 0.7,
    fill(parts) {
      parts.land.push(
        mountain(-0.12, -0.18, 0.55, 1.15, 1),
        mountain(0.36, -0.05, 0.34, 0.62, 4),
        mountain(-0.5, 0.12, 0.26, 0.4, 2),
      );
      forest(parts, 26, 0.55, 0.86);
    },
  },
  /** Houses around a light tower. */
  town: {
    deep: 1.9,
    turn: 3,
    fill(parts) {
      const { piece, land, chance } = parts;
      piece.push(
        at(paint(rod(0.07, 0.11, 0.62, 12), '#f4e6cf', 0.05), 0, 0.33, -0.1),
        at(paint(rod(0.11, 0.1, 0.03, 12), '#a5533f'), 0, 0.65, -0.1),
        at(paint(rod(0.055, 0.055, 0.1, 8), LAMP), 0, 0.71, -0.1),
        at(paint(rod(0, 0.11, 0.14, 12), '#b0503f'), 0, 0.83, -0.1),
      );
      for (let i = 0; i < 17; i++) {
        const [a, d] = [i * 2.4, 0.24 + 0.035 * i];
        const [x, z] = [Math.sin(a) * d, Math.cos(a) * d * 0.9];
        house(parts, x, z, chance(1.5, 1), pick(ROOFS, i), a);
      }
      forest(parts, 13, 0.6, 0.86);
      land.push(mountain(-0.4, -0.45, 0.3, 0.4, 3));
    },
  },
  /** An arch of rock with blossom on top. */
  gate: {
    deep: 1.2,
    turn: 5.3,
    fill(parts) {
      parts.land.push(
        limb(
          [
            vec(-0.62, -0.1, 0),
            vec(-0.6, 0.5, 0.02),
            vec(-0.28, 1.02, 0),
            vec(0.2, 1.05, -0.02),
            vec(0.56, 0.62, 0),
            vec(0.64, -0.1, 0.02),
          ],
          0.19,
          0.15,
          '#94808a',
          11,
          30,
        ),
      );
      blossom(parts, -0.3, 1.17, 0.13);
      blossom(parts, 0.12, 1.19, 0.17);
      forest(parts, 12, 0.3, 0.8);
    },
  },
  crystals: {
    deep: 2.2,
    turn: 7.6,
    fill(parts) {
      const { crystal, chance } = parts;
      for (let i = 0; i < 11; i++) {
        const inner = i % 3 === 0;
        const [a, d] = [(i / 11) * TAU + 0.3, inner ? 0.12 : 0.4];
        const h = inner ? 1.05 : chance(0.7, 0.3);
        const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
        const shape = merge([
          rod(0.055, 0.1, h, 6).translate(0, h / 2, 0),
          rod(0, 0.055, h * 0.24, 6).translate(0, h * 1.12, 0),
        ]);
        crystal.push(at(paint(shape, '#8fe3e6', 0.1, '#e8fcff'), x, 0, z, z, 0, -x));
      }
      forest(parts, 14, 0.55, 0.85);
    },
  },
};

/** One island as large as 1, from its middle to its shore. */
function make(kind: Kind, materials: Materials, { far }: Waters): Group {
  const { deep, turn, fill } = KINDS[kind];
  const parts: Parts = {
    chance: chanceFrom(4242 + deep * 100),
    land: [crag(deep, turn)],
    leaf: [],
    piece: [],
    crystal: [],
  };
  fill(parts);
  const group = new Group();
  const all: [BufferGeometry[], Material, number][] = [
    [parts.land, materials.land, 0.7],
    [parts.leaf, materials.leaf, 1.2],
    [parts.piece, materials.piece, 0.5],
    [parts.crystal, materials.crystal, 0.4],
  ];
  for (const [shapes, material, angle] of all)
    if (shapes.length > 0) add(group, join(shapes, angle), material);
  if (kind === 'mountain') {
    const water = add(group, sheet(0.2, 2.1, 0.12), far);
    water.position.set(0, -0.02, 0.93);
    water.renderOrder = 1;
  }
  return group;
}

export function makeLands(materials: Materials, waters: Waters) {
  const kinds: Record<Kind, Group> = {
    mountain: make('mountain', materials, waters),
    town: make('town', materials, waters),
    gate: make('gate', materials, waters),
    crystals: make('crystals', materials, waters),
  };
  const group = new Group();
  // The same shapes are drawn again: a clone shares them.
  const lands = LANDS.map((land) => ({ ...land, one: kinds[land.kind].clone() }));
  for (const { one, size } of lands) {
    one.scale.setScalar(size);
    group.add(one);
  }
  return {
    group,
    /** Lays out the first `count` as seen from `around`. */
    place(around: number, count: number) {
      for (const [i, { one, kind, turn, far }] of lands.entries()) {
        const a = around + turn;
        one.visible = i < count;
        one.position.x = Math.sin(a) * far;
        one.position.z = Math.cos(a) * far;
        // The water of a mountain is on the side you see.
        one.rotation.y = kind === 'mountain' ? a + Math.PI + 0.35 : i * 1.3;
      }
    },
    float(seconds: number) {
      for (const [i, { one, y, size }] of lands.entries())
        one.position.y = y + Math.sin(seconds * 0.16 + i * 2.1) * 0.03 * size;
    },
  };
}
