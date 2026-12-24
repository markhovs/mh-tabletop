/** Shapes for the gardens and everything that stands on them. */
import {
  BoxGeometry,
  BufferAttribute,
  type BufferGeometry,
  CatmullRomCurve3,
  Color,
  type ColorRepresentation,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  IcosahedronGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  Shape,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import {
  mergeGeometries,
  toCreasedNormals,
} from 'three/addons/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2;

/** Chance that comes out the same every time for the same start. */
export type Chance = (most?: number, least?: number) => number;
export function chanceFrom(start: number): Chance {
  let seed = start;
  return (most = 1, least = 0) => {
    seed = (seed * 16807) % 2147483647;
    return least + (seed / 2147483647) * (most - least);
  };
}

/** How far out a point is in a hex: 0 in the middle, 1 on its edge. */
export const outwards = (x: number, z: number): number =>
  Math.max(Math.abs(x), 0.5 * Math.abs(x) + 0.866 * Math.abs(z)) / 0.866;

/** From 0 at `a` to 1 at `b`, gently. */
export function step(a: number, b: number, x: number): number {
  const k = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
}

/** Soft hills between about -0.75 and 0.75. */
export const wave = (x: number, z: number, shift = 0): number =>
  Math.sin(x * 4.1 + shift) * Math.cos(z * 3.7 + shift * 1.7) * 0.5 +
  Math.sin(x * 9.3 + z * 7.1 + shift) * 0.25;

export const vec = (x = 0, y = 0, z = 0): Vector3 => new Vector3(x, y, z);
export const ball = (radius: number, detail = 2) =>
  new IcosahedronGeometry(radius, detail);
export const rod = (top: number, bottom: number, height: number, sides = 10) =>
  new CylinderGeometry(top, bottom, height, sides);
export const box = (width: number, height: number, depth: number) =>
  new BoxGeometry(width, height, depth);
/** Turned on a lathe from points of radius and height. */
export const turned = (points: readonly (readonly [number, number])[], sides = 22) =>
  new LatheGeometry(
    points.map(([r, y]) => new Vector2(r, y)),
    sides,
  );

/**
 * Paints a shape in one colour, towards `top` higher up, and a little uneven by
 * `vary`. All painted shapes have the same attributes, so they can be merged.
 */
export function paint(
  shape: BufferGeometry,
  colour: ColorRepresentation,
  vary = 0,
  top: ColorRepresentation | null = null,
): BufferGeometry {
  const painted = shape.index === null ? shape : shape.toNonIndexed();
  painted.deleteAttribute('uv');
  const points = painted.getAttribute('position');
  const colours = new Float32Array(points.count * 3);
  const base = new Color(colour);
  const high = top === null ? null : new Color(top);
  const mixed = new Color();
  painted.computeBoundingBox();
  const low = painted.boundingBox?.min.y ?? 0;
  const height = (painted.boundingBox?.max.y ?? 0) - low || 1;
  for (let i = 0; i < points.count; i++) {
    const [x, y, z] = [points.getX(i), points.getY(i), points.getZ(i)];
    mixed.copy(base);
    if (high !== null) mixed.lerp(high, step(0.35, 1, (y - low) / height));
    if (vary !== 0) mixed.multiplyScalar(1 + vary * wave(x * 3, z * 3 + y * 5));
    mixed.toArray(colours, i * 3);
  }
  painted.setAttribute('color', new BufferAttribute(colours, 3));
  return painted;
}

/** Puts a shape somewhere, turned and scaled. */
export const at = (
  shape: BufferGeometry,
  x = 0,
  y = 0,
  z = 0,
  turnX = 0,
  turnY = 0,
  turnZ = 0,
  scale = 1,
): BufferGeometry =>
  shape.applyMatrix4(
    new Matrix4().compose(
      vec(x, y, z),
      new Quaternion().setFromEuler(new Euler(turnX, turnY, turnZ)),
      vec(scale, scale, scale),
    ),
  );

/** Makes a shape uneven, like stone or a tree's crown. */
export function lump(shape: BufferGeometry, by: number, fine = 1): BufferGeometry {
  const points = shape.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const [x, y, z] = [points.getX(i), points.getY(i), points.getZ(i)];
    const s =
      1 +
      by *
        (Math.sin(x * 9 * fine + y * 7 * fine) * Math.cos(z * 8 * fine + y * 5 * fine) +
          0.5 * Math.sin(x * 21 * fine + z * 17 * fine));
    points.setXYZ(i, x * s, y * s, z * s);
  }
  return shape;
}

/** A trunk, branch, root or rope through these points, from one thickness to another. */
export function limb(
  through: Vector3[],
  from: number,
  to: number,
  colour: ColorRepresentation,
  sides = 8,
  parts = 14,
): BufferGeometry {
  const path = new CatmullRomCurve3(through);
  const tube = new TubeGeometry(path, parts, 1, sides);
  const points = tube.getAttribute('position');
  const point = vec();
  for (let i = 0; i <= parts; i++) {
    const middle = path.getPointAt(i / parts);
    const radius = from + (to - from) * (i / parts);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      point
        .fromBufferAttribute(points, k)
        .sub(middle)
        .multiplyScalar(radius * (1 + 0.16 * Math.sin(j * 2.4 + i * 0.7)))
        .add(middle);
      points.setXYZ(k, point.x, point.y, point.z);
    }
  }
  return paint(tube, colour, 0.12);
}

/** A flat rock with an uneven rim. */
export function slab(
  chance: Chance,
  radius: number,
  height: number,
  colour: ColorRepresentation,
  top: ColorRepresentation,
  { sides = 18, rough = 0.1, bevel = 0.018 } = {},
): BufferGeometry {
  const rim = new Shape();
  const turn = chance(TAU);
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * TAU;
    const r =
      radius *
      (1 +
        rough * Math.sin(a * 3 + turn) +
        rough * 0.6 * Math.sin(a * 7 + turn * 2) +
        chance(rough * 0.3));
    if (i === 0) rim.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else rim.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const rock = new ExtrudeGeometry(rim, {
    depth: height - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  });
  return paint(rock.translate(0, 0, bevel).rotateX(-Math.PI / 2), colour, 0.1, top);
}

/** One shape out of many painted ones. */
export function merge(shapes: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(shapes);
  if (merged === null) throw new Error('these shapes don’t go together');
  for (const shape of shapes) shape.dispose();
  return merged;
}

/** One shape out of many, sharp where faces meet at more than `angle` and smooth elsewhere. */
export const carve = (shapes: BufferGeometry[], angle = 0.7): BufferGeometry =>
  toCreasedNormals(merge(shapes), angle);
