/** Bridges, cottages and windmills: small painted models with lanterns. */
import {
  type BufferGeometry,
  Color,
  CustomBlending,
  GreaterDepth,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NotEqualStencilFunc,
  OctahedronGeometry,
  ReplaceStencilOp,
  TorusGeometry,
} from 'three';

import { SIDES, type Side, type SideId } from '../../content/people';
import type { Piece } from '../../types';
import type { Materials } from './materials';
import {
  at,
  ball,
  box,
  carve,
  limb,
  merge,
  paint,
  rod,
  TAU,
  turned,
  vec,
} from './sculpt';

/** The lanterns are known to the material by this colour. */
export const LAMP = '#ffe4a0';
const [WOOD, DOOR, WALL, STONE] = ['#b98a5a', '#6a4328', '#f4e8d0', '#a3927e'];
const IVORY = '#fff2d2';

const shade = (colour: string, k: number) =>
  `#${new Color(colour).multiplyScalar(k).getHexString()}`;
const trimOf = ({ colour, trim }: Side) => trim ?? shade(colour, 0.62);

/** What stands on every roof. */
const finial = (sign: Side['sign']): BufferGeometry => {
  switch (sign) {
    case 'ball':
      return ball(0.03, 2);
    case 'peak':
      return rod(0, 0.034, 0.075, 3);
    case 'block':
      return box(0.046, 0.046, 0.046);
    case 'gem':
      return new OctahedronGeometry(0.036);
    case 'star':
      return merge(
        [0, 1, 2, 3, 4].map((i) => {
          const a = (i * TAU) / 5;
          const [x, y] = [Math.sin(a) * 0.024, Math.cos(a) * 0.024 + 0.012];
          return at(rod(0, 0.017, 0.052, 4), x, y, 0, 0, 0, -a);
        }),
      );
    case 'moon':
      return at(new TorusGeometry(0.032, 0.013, 7, 14, 4.3), 0, 0.014, 0, 0, 0, 1);
  }
};

const grown = (shapes: BufferGeometry[], by: number) =>
  shapes.map((shape) => at(shape, 0, 0, 0, 0, 0, 0, by));

function bridge(side: Side): BufferGeometry {
  const { colour } = side;
  const trim = trimOf(side);
  const deck = (x: number) => 0.06 + x * x * 0.55;
  const parts: BufferGeometry[] = [];
  for (let i = -4; i <= 4; i++) {
    const x = i * 0.08;
    parts.push(
      at(paint(box(0.066, 0.022, 0.24), WOOD, 0.12), x, deck(x)),
      at(paint(box(0.08, 0.013, 0.15), colour), x, deck(x) + 0.017, 0, 0, 0, x * 1.1),
      ...[-0.083, 0.083].map((z) =>
        at(paint(box(0.08, 0.014, 0.016), trim), x, deck(x) + 0.018, z, 0, 0, x * 1.1),
      ),
    );
  }
  const rope = side.trim === undefined ? 0.013 : 0.017;
  for (const z of [-0.124, 0.124]) {
    for (const x of [-0.34, 0.34])
      parts.push(
        at(paint(rod(0.019, 0.026, 0.23, 8), colour), x, deck(x) + 0.07, z),
        at(paint(rod(0.03, 0.03, 0.014, 8), trim), x, deck(x) + 0.178, z),
        at(paint(ball(0.027, 1), LAMP), x, deck(x) + 0.206, z),
        at(paint(rod(0, 0.034, 0.026, 8), trim), x, deck(x) + 0.238, z),
      );
    parts.push(
      limb(
        [
          vec(-0.34, 0.27, z),
          vec(-0.17, 0.19, z),
          vec(0, 0.165, z),
          vec(0.17, 0.19, z),
          vec(0.34, 0.27, z),
        ],
        rope,
        rope,
        side.trim ?? colour,
        6,
        14,
      ),
      ...[-0.2, -0.07, 0.07, 0.2].map((x) =>
        at(paint(rod(0.006, 0.006, 0.1, 5), trim), x, deck(x) + 0.055, z),
      ),
    );
  }
  return carve(parts, 0.7);
}

/** The roof of a cottage from its eaves to its top, as points of radius and height. */
const ROOF = [
  [0.178, 0.13],
  [0.168, 0.152],
  [0.128, 0.182],
  [0.098, 0.222],
  [0.072, 0.268],
  [0.046, 0.322],
  [0.02, 0.376],
  [0, 0.384],
] as const;

function cottage(side: Side): BufferGeometry {
  const { colour, sign } = side;
  const trim = trimOf(side);
  const soft = shade(colour, 0.8);
  const roof = ROOF.slice(1).map(([r, y], i) => {
    const [below, from] = ROOF[i] ?? [0, 0];
    return paint(
      turned([
        [below, from],
        [r + (i < 5 ? 0.012 : 0), y],
      ]),
      i === 0 ? trim : i % 2 ? colour : soft,
    );
  });
  const parts = [
    paint(
      turned([
        [0, 0],
        [0.14, 0],
        [0.138, 0.03],
        [0.124, 0.034],
      ]),
      STONE,
      0.12,
    ),
    paint(
      turned([
        [0.12, 0.03],
        [0.112, 0.09],
        [0.118, 0.15],
      ]),
      WALL,
    ),
    ...roof,
    paint(
      turned([
        [0.178, 0.13],
        [0.1, 0.142],
      ]),
      DOOR,
    ),
    at(paint(finial(sign), IVORY), 0, 0.405),
    at(paint(box(0.058, 0.088, 0.02), DOOR), 0, 0.072, 0.117),
    at(paint(box(0.078, 0.012, 0.05), STONE), 0, 0.028, 0.142),
    ...[-1.05, 1.05, 2.5, 3.8].flatMap((a) => [
      at(
        paint(rod(0.027, 0.027, 0.014, 12), trim).rotateX(1.57),
        Math.sin(a) * 0.114,
        0.092,
        Math.cos(a) * 0.114,
        0,
        a,
      ),
      at(
        paint(rod(0.019, 0.019, 0.02, 10), LAMP).rotateX(1.57),
        Math.sin(a) * 0.116,
        0.092,
        Math.cos(a) * 0.116,
        0,
        a,
      ),
    ]),
    at(paint(box(0.036, 0.12, 0.036), STONE, 0.1), -0.075, 0.262, -0.03),
    at(paint(box(0.046, 0.014, 0.046), trim), -0.075, 0.325, -0.03),
  ];
  return carve(grown(parts, 1.42), 0.6);
}

/** Where the sails of a windmill turn. */
const HUB = { y: 0.652, z: 0.285 };

function windmill(side: Side): BufferGeometry {
  const { colour, sign } = side;
  const trim = trimOf(side);
  const round = (hue: string, vary: number, ...points: [number, number][]) =>
    paint(turned(points), hue, vary);
  const window = (a: number, r: number, y: number, high: number) =>
    at(
      paint(box(high * 0.76, high, 0.02), LAMP),
      Math.sin(a) * r,
      y,
      Math.cos(a) * r,
      0,
      a,
    );
  const parts = [
    round(STONE, 0.12, [0, 0], [0.185, 0], [0.18, 0.045], [0.16, 0.05]),
    round(WALL, 0, [0.158, 0.045], [0.136, 0.16], [0.112, 0.3], [0.1, 0.43]),
    round(colour, 0, [0.152, 0.115], [0.156, 0.12], [0.143, 0.195], [0.136, 0.198]),
    round(trim, 0, [0.152, 0.108], [0.158, 0.116]),
    round(trim, 0, [0.136, 0.196], [0.145, 0.204], [0.133, 0.212]),
    round(WOOD, 0, [0.1, 0.3], [0.168, 0.306], [0.168, 0.318], [0.1, 0.322]),
    ...Array.from({ length: 10 }, (_, i) =>
      at(
        paint(rod(0.005, 0.005, 0.05, 5), WOOD),
        Math.sin((i / 10) * TAU) * 0.16,
        0.34,
        Math.cos((i / 10) * TAU) * 0.16,
      ),
    ),
    at(paint(new TorusGeometry(0.16, 0.006, 5, 26).rotateX(1.57), trim), 0, 0.365),
    round(
      colour,
      0,
      [0.138, 0.425],
      [0.142, 0.44],
      [0.128, 0.5],
      [0.092, 0.56],
      [0.04, 0.598],
      [0, 0.604],
    ),
    round(trim, 0, [0.1, 0.42], [0.146, 0.424], [0.146, 0.442], [0.136, 0.45]),
    at(paint(finial(sign), IVORY), 0, 0.625),
    at(paint(rod(0.02, 0.02, 0.12, 8), DOOR), 0, 0.45, 0.13, 1.57),
    at(paint(ball(0.03, 1), trim), 0, 0.45, 0.205),
    at(paint(box(0.064, 0.1, 0.02), DOOR), 0, 0.095, 0.152),
    ...[0, 2.1, 4.2].map((a) => window(a, 0.122, 0.255, 0.048)),
    ...[1.05, 3.14, 5.2].map((a) => window(a, 0.106, 0.385, 0.044)),
  ];
  return carve(grown(parts, 1.45), 0.6);
}

function sails(side: Side): BufferGeometry {
  const slats = [0.14, 0.2, 0.26, 0.32, 0.38];
  return carve(
    [0, 1, 2, 3].flatMap((i) => {
      const turn = (shape: BufferGeometry, tilt = 0) =>
        at(shape, 0, 0, 0, 0, tilt, (i * Math.PI) / 2);
      return [
        turn(paint(box(0.02, 0.44, 0.016), DOOR).translate(0, 0.22, 0)),
        ...slats.map((y) =>
          turn(paint(box(0.11, 0.007, 0.01), DOOR).translate(0.06, y, 0)),
        ),
        turn(
          paint(box(0.104, 0.23, 0.006), '#fff4dc').translate(0.062, 0.235, 0.003),
          -0.12,
        ),
        turn(paint(box(0.108, 0.085, 0.012), side.colour).translate(0.062, 0.385, 0.002)),
        turn(
          paint(box(0.108, 0.014, 0.014), trimOf(side)).translate(0.062, 0.337, 0.002),
        ),
      ];
    }),
  );
}

const MAKERS: Record<Piece | 'sails', (side: Side) => BufferGeometry> = {
  bridge,
  cottage,
  windmill,
  sails,
};

/** Everyone's pieces, each shape made once. */
export class Workshop {
  readonly #shapes = new Map<string, BufferGeometry>();
  readonly #materials: Materials;
  /** Shows a piece in its colour where a garden hides it. */
  readonly #behind = SIDES.map(
    ({ colour }) =>
      new MeshBasicMaterial({
        color: new Color(colour).multiplyScalar(0.8),
        depthFunc: GreaterDepth,
        depthWrite: false,
        blending: CustomBlending,
        opacity: 0.46,
        stencilWrite: true,
        stencilRef: 1,
        stencilFunc: NotEqualStencilFunc,
        stencilZPass: ReplaceStencilOp,
      }),
  );
  readonly #ghost = new MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    roughness: 0.5,
    emissive: '#ffb84d',
    emissiveIntensity: 0.35,
  });

  constructor(materials: Materials) {
    this.#materials = materials;
  }

  #shape(what: Piece | 'sails', side: SideId): BufferGeometry {
    const key = `${what}-${side}`;
    const known = this.#shapes.get(key);
    if (known !== undefined) return known;
    const made = MAKERS[what](SIDES[side]);
    this.#shapes.set(key, made);
    return made;
  }

  /** A piece to stand on the island; `ghost` is one that isn't built yet. */
  make(what: Piece, side: SideId, ghost = false) {
    const group = new Group();
    const shape = this.#shape(what, side);
    const body = new Mesh(shape, ghost ? this.#ghost : this.#materials.piece);
    body.castShadow = body.receiveShadow = !ghost;
    group.add(body);
    if (!ghost) {
      const behind = new Mesh(shape, this.#behind[side]);
      behind.renderOrder = 1;
      body.renderOrder = 2;
      group.add(behind);
    }
    let turning: Mesh | null = null;
    if (what === 'windmill') {
      turning = new Mesh(this.#shape('sails', side), body.material);
      turning.position.set(0, HUB.y, HUB.z);
      turning.renderOrder = body.renderOrder;
      group.add(turning);
    }
    return { group, sails: turning };
  }

  dispose() {
    for (const shape of this.#shapes.values()) shape.dispose();
    for (const material of [...this.#behind, this.#ghost]) material.dispose();
  }
}
