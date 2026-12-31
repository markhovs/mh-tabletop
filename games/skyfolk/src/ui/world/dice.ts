/** Two dice in front of the camera, or a single one. */
import {
  Group,
  Mesh,
  MeshStandardMaterial,
  type PerspectiveCamera,
  Quaternion,
  SphereGeometry,
  type Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { carve, paint, vec } from './sculpt';

/** Where the dots of each face are, in steps from its middle. */
export const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
  ],
  5: [
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [0, 0],
  ],
  6: [
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, 0],
    [1, 0],
  ],
};
/** Which way each face looks, from 1 to 6: opposite faces make 7. */
const FACES = [
  vec(0, 0, 1),
  vec(0, 1, 0),
  vec(1, 0, 0),
  vec(-1, 0, 0),
  vec(0, -1, 0),
  vec(0, 0, -1),
];
const faceOf = (value: number): Vector3 => FACES[value - 1] ?? vec(0, 0, 1);

const makeDie = () =>
  carve(
    [
      paint(new RoundedBoxGeometry(1, 1, 1, 4, 0.16), '#fbf0dc'),
      ...FACES.flatMap((face, i) => {
        const turn = new Quaternion().setFromUnitVectors(vec(0, 0, 1), face);
        const one = i === 0;
        return (PIPS[i + 1] ?? []).map(([x, y]) =>
          paint(
            new SphereGeometry(one ? 0.13 : 0.088, 14, 8)
              .scale(1, 1, 0.3)
              .translate(x * 0.25, y * 0.25, 0.495)
              .applyQuaternion(turn),
            one ? '#d8432c' : '#3b2f6b',
          ),
        );
      }),
    ],
    0.5,
  );

const DISTANCE = -7;
/** How the throw goes, from 0 to 1. */
export type Throw = (k: number) => void;

export class Dice {
  readonly group = new Group();
  readonly #dice: [Mesh, Mesh];

  constructor() {
    const shape = makeDie();
    const material = new MeshStandardMaterial({
      color: '#d9d0c6',
      vertexColors: true,
      roughness: 0.4,
      emissive: '#ffe8c8',
      emissiveIntensity: 0.05,
      transparent: true,
      fog: false,
    });
    this.#dice = [new Mesh(shape, material), new Mesh(shape, material)];
    for (const die of this.#dice) die.renderOrder = 30;
    this.group.add(...this.#dice);
    this.group.visible = false;
  }

  /**
   * Dice that fly in from `from`, given from -1 to 1 across and up the screen,
   * and come to lie so that they show `values`. Then they go away downwards.
   */
  thrown(
    values: readonly [number, number?],
    from: readonly [number, number],
    camera: PerspectiveCamera,
  ): { roll: Throw; leave: Throw } {
    const half = Math.tan((camera.fov * Math.PI) / 360) * -DISTANCE;
    const wide = half * camera.aspect;
    const size = Math.min(0.17 * half, 0.23 * wide);
    const start = vec(from[0] * wide, from[1] * half, DISTANCE);
    const spin = () => Math.random() - 0.5;
    const plan = this.#dice.flatMap((die, i) => {
      const value = values[i as 0 | 1];
      die.visible = value !== undefined;
      if (value === undefined) return [];
      // One alone lies in the middle.
      const side = values.length === 1 ? 0 : i === 0 ? -1 : 1;
      const towards = vec(side * 0.11, i === 0 ? -0.04 : 0.05, 1).normalize();
      const lies = new Quaternion()
        .setFromUnitVectors(faceOf(value), towards)
        .premultiply(new Quaternion().setFromAxisAngle(towards, spin() * 0.9));
      const end = vec(side * size * 0.82, (i === 0 ? -0.12 : 0.1) * size, DISTANCE);
      const axis = vec(spin(), spin(), spin()).normalize();
      return [{ die, lies, end, axis, turns: 13 + Math.random() * 5, late: i * 0.07 }];
    });
    const turn = new Quaternion();
    return {
      roll: (k) => {
        this.group.visible = true;
        for (const { die, lies, end, axis, turns, late } of plan) {
          const u = Math.min(1, Math.max(0, (k - late) / (1 - late)));
          const e = 1 - (1 - u) ** 2.4;
          const hop = Math.abs(Math.sin(u * Math.PI * 2.5)) * (1 - u) ** 1.3 * size * 3.4;
          die.position.lerpVectors(start, end, e);
          die.position.y += hop;
          die.position.z += hop * 0.3;
          die.quaternion
            .copy(lies)
            .premultiply(turn.setFromAxisAngle(axis, (1 - e) * turns));
          die.scale.setScalar(size * Math.min(1, 0.25 + u * 4));
        }
      },
      leave: (k) => {
        for (const { die, end } of plan) {
          die.position.lerpVectors(end, vec(end.x * 0.3, -half * 0.4, DISTANCE), k);
          die.scale.setScalar(size * (1 - k) + 0.0001);
        }
        if (k === 1) this.group.visible = false;
      },
    };
  }
}
