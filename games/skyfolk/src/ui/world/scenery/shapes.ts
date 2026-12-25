/** Helpers for all that is far away: it casts no shadows and takes none. */
import {
  type BufferGeometry,
  Color,
  type ColorRepresentation,
  type InstancedMesh,
  type Material,
  Mesh,
  type Object3D,
} from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

import { shapeOf } from '../garden';
import { merge } from '../sculpt';

export type Point = readonly [x: number, y: number, z: number];

export function add(group: Object3D, shape: BufferGeometry, material: Material): Mesh {
  const mesh = new Mesh(shape, material);
  group.add(mesh);
  return mesh;
}

/** One shape out of painted ones that were made in different ways. */
export function join(shapes: BufferGeometry[], angle: number): BufferGeometry {
  for (const shape of shapes) shape.deleteAttribute('normal');
  const joined = merge(shapes);
  joined.computeVertexNormals();
  return toCreasedNormals(joined, angle);
}

/** Paints each triangle by itself, from the middle of it. */
export function dye(
  shape: BufferGeometry,
  colourAt: (x: number, y: number, z: number) => Color,
) {
  const points = shape.getAttribute('position');
  const colours = shape.getAttribute('color');
  const mean = (of: (i: number) => number, i: number) =>
    (of(i) + of(i + 1) + of(i + 2)) / 3;
  for (let i = 0; i < points.count; i += 3) {
    const { r, g, b } = colourAt(
      mean((k) => points.getX(k), i),
      mean((k) => points.getY(k), i),
      mean((k) => points.getZ(k), i),
    );
    for (let k = i; k < i + 3; k++) colours.setXYZ(k, r, g, b);
  }
}

/** A flat fin between the points of its leading and its trailing edge. */
export function fin(
  leading: readonly Point[],
  trailing: readonly Point[],
  from: ColorRepresentation,
  to: ColorRepresentation,
): BufferGeometry {
  const points: number[] = [];
  const colours: number[] = [];
  const [base, tip] = [new Color(from), new Color(to)];
  for (let i = 0; i + 1 < leading.length; i++) {
    const [a, b] = [leading[i], leading[i + 1]];
    const [c, d] = [trailing[i], trailing[i + 1]];
    if (a === undefined || b === undefined || c === undefined || d === undefined) break;
    points.push(...a, ...b, ...c, ...c, ...b, ...d);
    const colour = base.clone().lerp(tip, (0.5 * i) / (leading.length - 1));
    for (let k = 0; k < 6; k++) colours.push(colour.r, colour.g, colour.b);
  }
  return shapeOf(points, colours);
}

export const mirrored = (points: readonly Point[]): Point[] =>
  points.map(([x, y, z]) => [-x, y, z]);

/** Many of one thing are far away too. */
export function unshaded<Many extends InstancedMesh>(mesh: Many): Many {
  mesh.receiveShadow = false;
  return mesh;
}
