/** What lies at the small islands, lanterns, cards and harbours, and the villages with their kites. */
import {
  type BufferGeometry,
  DoubleSide,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  type Sprite,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
} from 'three';

import { KITES } from '../../content';
import { cornerOf } from '../../land';
import { isGround, landOf } from '../../maps';
import type { Board, Gift, Village } from '../../types';
import { backArt } from '../art';
import { add, type Tick } from './garden';
import { makeBalloon } from './harbours';
import { numberSign } from './labels';
import type { Materials } from './materials';
import { LAMP } from './pieces';
import { gardenAt, giftAt, homeAt } from './places';
import {
  at,
  ball,
  box,
  carve,
  chanceFrom,
  limb,
  merge,
  paint,
  rod,
  TAU,
  turned,
  vec,
} from './sculpt';

/** How large lanterns and cards are, how high they float, and how high the balloon of a harbour. */
const FLOATS = { size: 1.75, high: 0.42, balloon: 0.18 };
const [IRON, TASSEL, GOLD] = ['#7a4a1c', '#d8332c', '#e8b64a'];
const [STRAW, WOOD, WALL] = ['#d9a94e', '#8a5a34', '#fff0d2'];
const HUES = ['#ff7a59', '#ffd23c', '#7be0b0', '#ff9fc4', '#8fd0ff'] as const;
/** The top of the pole that every string is tied to, and where the number is. */
const POLE = 0.76;
const NUMBER = { y: 0.02, front: 0.42 };

/** Where each kite of a village flies: one behind the other on a string that bends in the wind. */
const kiteAt = (i: number) =>
  [0.12 + i * 0.19 + i * i * 0.014, 0.92 + i * 0.3 - i * i * 0.012] as const;

/** Paper, brightest at its flame. */
function paper(): BufferGeometry {
  const outline = [
    [0.001, -0.13],
    [0.055, -0.13],
    [0.1, -0.07],
    [0.118, 0],
    [0.1, 0.07],
    [0.055, 0.13],
    [0.001, 0.13],
  ] as const;
  const shape = paint(
    new LatheGeometry(
      outline.map(([x, y]) => new Vector2(x, y)),
      14,
    ),
    '#fff',
  );
  const points = shape.getAttribute('position');
  const colours = shape.getAttribute('color');
  for (let i = 0; i < points.count; i++) {
    const light = 1.75 - Math.abs(points.getY(i)) * 4.2;
    colours.setXYZ(i, light * 0.92, light * 0.43, light * 0.05);
  }
  return shape;
}

/** What holds the paper of a lantern, with a loop on top and a tassel below. */
const holder = () =>
  carve([
    at(paint(rod(0.062, 0.062, 0.025, 12), IRON), 0, 0.14),
    at(paint(rod(0.062, 0.062, 0.025, 12), IRON), 0, -0.14),
    at(paint(rod(0.004, 0.004, 0.12, 5), IRON), 0, 0.2),
    at(paint(rod(0.018, 0.006, 0.1, 6), TASSEL), 0, -0.21),
  ]);

/** A loft on stilts with a roof of straw, and the pole for the kites. */
const loft = () =>
  carve(
    [
      ...[0, 1, 2, 3].map((i) => {
        const turn = (i * TAU) / 4 + 0.8;
        const leg = paint(rod(0.014, 0.018, 0.16, 6), WOOD);
        return at(leg, Math.sin(turn) * 0.1, 0.06, Math.cos(turn) * 0.1);
      }),
      at(paint(rod(0.17, 0.17, 0.02, 14), '#b98a5a', 0.1), 0, 0.13),
      paint(
        turned(
          [
            [0.115, 0.13],
            [0.12, 0.27],
          ],
          14,
        ),
        WALL,
      ),
      paint(
        turned(
          [
            [0.215, 0.25],
            [0.2, 0.275],
            [0.12, 0.36],
            [0.05, 0.44],
            [0, 0.46],
          ],
          14,
        ),
        STRAW,
        0.16,
        '#f0cf7a',
      ),
      ...[0, 1, 2, 3, 4].map((i) => {
        const turn = (i * TAU) / 5;
        const [x, z] = [Math.sin(turn) * 0.118, Math.cos(turn) * 0.118];
        return at(paint(box(0.045, 0.06, 0.02), LAMP), x, 0.2, z, 0, turn);
      }),
      at(paint(rod(0.009, 0.012, 0.34, 6), WOOD), 0, 0.58),
      at(paint(ball(0.024, 1), '#ffcf6a'), 0, POLE),
    ],
    0.6,
  );

function wing(points: readonly (readonly [number, number])[], colour: string) {
  const [[x, y] = [0, 0], ...rest] = points;
  const outline = new Shape();
  outline.moveTo(x, y);
  for (const [a, b] of rest) outline.lineTo(a, b);
  return paint(new ShapeGeometry(outline), colour);
}

/** Two wings on a dark frame, with a tail. */
const kite = (hue: string) =>
  merge([
    wing(
      [
        [0, 0.19],
        [-0.135, 0.05],
        [0, -0.2],
      ],
      hue,
    ),
    wing(
      [
        [0, 0.19],
        [0, -0.2],
        [0.135, 0.05],
      ],
      '#fff0cc',
    ),
    limb(
      [
        vec(0, -0.2, 0),
        vec(0.06, -0.26, 0.01),
        vec(-0.02, -0.32, 0),
        vec(0.05, -0.38, 0),
      ],
      0.012,
      0.006,
      hue,
      4,
      10,
    ),
    wing(
      [
        [0, 0.225],
        [-0.165, 0.05],
        [0, -0.235],
        [0.165, 0.05],
      ],
      '#5b3a2c',
    ).translate(0, 0, -0.006),
  ]);

/** The string that so many kites are on. */
const string = (count: number) =>
  limb(
    [
      vec(0, POLE, 0),
      ...Array.from({ length: count }, (_, i) => vec(...kiteAt(i), -0.01)),
    ],
    0.008,
    0.008,
    '#fff4dc',
    4,
    16,
  );

const EACH = Array.from({ length: KITES.each }, (_, i) => i);

interface Lying {
  group: Group;
  key: string;
  tick: Tick;
  /** What was made only for this one. */
  own: () => void;
  facing: boolean;
}
interface Loft {
  group: Group;
  kites: Group[];
  strings: Mesh[];
  sign: Sprite;
  /** At the bottom of its island, where a kite to the right would fly over another village. */
  low: boolean;
  left: number;
}

/** Everything of this kind on one map. Each shape is made once, and only where it is needed. */
export class Finds {
  readonly group = new Group();
  readonly #materials: Materials;
  readonly #shapes = new Map<string, BufferGeometry>();
  readonly #glow = new MeshBasicMaterial({ vertexColors: true });
  readonly #cloth = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  #back: MeshBasicMaterial | null = null;
  readonly #lying = new Map<number, Lying>();
  readonly #lofts = new Map<number, Loft>();
  /** Something came that has to be drawn. */
  readonly #changed: () => void;

  constructor(materials: Materials, changed: () => void) {
    this.#materials = materials;
    this.#changed = changed;
    this.#cloth.color.setScalar(1.12);
  }

  #shape(name: string, make: () => BufferGeometry): BufferGeometry {
    const known = this.#shapes.get(name);
    if (known !== undefined) return known;
    const made = make();
    this.#shapes.set(name, made);
    return made;
  }

  /** Puts there what still lies around the islands, and takes away what somebody found. */
  lay(board: Board, gifts: Readonly<Record<number, Gift>>) {
    const keyOf = (gift: Gift) =>
      gift.kind === 'harbour' ? `harbour ${gift.good}` : gift.kind;
    for (const [edge, { group, key, own }] of this.#lying) {
      const gift = gifts[edge];
      if (gift !== undefined && keyOf(gift) === key) continue;
      group.removeFromParent();
      own();
      this.#lying.delete(edge);
    }
    for (const [name, gift] of Object.entries(gifts)) {
      const edge = Number(name);
      if (this.#lying.has(edge)) continue;
      const lying = this.#make(gift, edge);
      const { x, z } = giftAt(board, edge, gift);
      lying.group.position.set(x, 0, z);
      lying.tick(0, 0);
      this.group.add(lying.group);
      this.#lying.set(edge, { ...lying, key: keyOf(gift) });
    }
  }

  #make(gift: Gift, edge: number): Omit<Lying, 'key'> {
    const group = new Group();
    const { piece } = this.#materials;
    const nothing = () => {};
    if (gift.kind === 'harbour') {
      const balloon = makeBalloon(gift.good, this.#materials, chanceFrom(777 + edge));
      balloon.group.position.y = FLOATS.balloon;
      group.add(balloon.group);
      const { tick, dispose: own } = balloon;
      return { group, tick, own, facing: false };
    }
    const thing = new Group();
    thing.scale.setScalar(FLOATS.size);
    group.add(thing);
    const sways = (seconds: number) => {
      thing.position.y = FLOATS.high + Math.sin(seconds * 1.1 + edge) * 0.04;
    };
    if (gift.kind === 'lantern') {
      add(thing, this.#shape('paper', paper), this.#glow, false);
      add(thing, this.#shape('holder', holder), piece);
      const tick = (seconds: number) => {
        sways(seconds);
        thing.rotation.z = Math.sin(seconds * 0.9 + edge * 2) * 0.08;
      };
      return { group, tick, own: nothing, facing: false };
    }
    // Its back to both sides: nobody knows what it is.
    const face = this.#shape('face', () => new PlaneGeometry(0.27, 0.39));
    for (const side of [1, -1]) {
      const mesh = new Mesh(face, this.#backs);
      mesh.position.z = side * 0.006;
      thing.add(mesh);
    }
    const rim = this.#shape('rim', () => carve([paint(box(0.3, 0.42, 0.007), GOLD)]));
    add(thing, rim, piece);
    thing.rotation.set(-0.25, 0, 0.08, 'YXZ');
    const tick = (seconds: number) => {
      sways(seconds);
      thing.rotation.y = Math.sin(seconds * 0.7 + edge) * 0.45;
    };
    return { group, tick, own: nothing, facing: true };
  }

  get #backs(): MeshBasicMaterial {
    if (this.#back !== null) return this.#back;
    const map = new TextureLoader().load(backArt, this.#changed);
    map.colorSpace = SRGBColorSpace;
    this.#back = new MeshBasicMaterial({ map, side: DoubleSide });
    return this.#back;
  }

  /** The villages by their corners, each with the kites that it still has. */
  settle(board: Board, villages: Readonly<Record<number, Village>>) {
    for (const [name, { number, left }] of Object.entries(villages)) {
      const corner = Number(name);
      const loft = this.#lofts.get(corner) ?? this.#build(board, corner, number);
      if (loft.left === left) continue;
      loft.left = left;
      loft.kites.forEach((one, i) => {
        one.visible = i < left;
      });
      loft.strings.forEach((one, i) => {
        one.visible = i === left - 1;
      });
      loft.sign.material.color
        .set(left > 0 ? '#ffffff' : '#8d8aa6')
        .multiplyScalar(left > 0 ? 1.25 : 1);
    }
  }

  #build(board: Board, corner: number, number: number): Loft {
    const land = landOf(board);
    const { x, z } = homeAt(land, corner);
    const group = new Group();
    group.position.set(x, 0, z);
    add(group, this.#shape('loft', loft), this.#materials.piece);
    const kites = EACH.map((i) => {
      const one = new Group();
      const shape = this.#shape(`kite ${i}`, () => kite(HUES[i % HUES.length] ?? GOLD));
      const mesh = new Mesh(shape, this.#cloth);
      mesh.rotation.set(-0.62, 0, -0.42);
      mesh.scale.setScalar(1.25);
      one.add(mesh);
      one.position.set(...kiteAt(i), 0);
      group.add(one);
      return one;
    });
    const strings = EACH.map((i) => {
      const line = new Mesh(
        this.#shape(`string ${i}`, () => string(i + 1)),
        this.#glow,
      );
      group.add(line);
      return line;
    });
    const sign = numberSign(number);
    sign.position.set(0, NUMBER.y, NUMBER.front);
    group.add(sign);
    this.group.add(group);
    const low = cornerOf(land, corner).hexes.some(
      (hex) => isGround(board, hex) && gardenAt(land, hex).z < z,
    );
    const made = { group, kites, strings, sign, low, left: -1 };
    this.#lofts.set(corner, made);
    return made;
  }

  /** How large the numbers of the villages are: as those of the gardens. */
  size(numbers: number) {
    for (const { sign } of this.#lofts.values()) sign.scale.setScalar(numbers);
  }

  /** Cards and villages turn to whoever looks, from this way around the island. */
  face(around: number, wide: boolean) {
    for (const { group, facing } of this.#lying.values())
      if (facing) group.rotation.y = around;
    for (const { group, low } of this.#lofts.values()) {
      group.rotation.y = around;
      group.scale.x = low && wide ? -1 : 1;
    }
  }

  tick(seconds: number, passed: number) {
    for (const { tick } of this.#lying.values()) tick(seconds, passed);
    for (const [corner, { kites }] of this.#lofts)
      kites.forEach((one, i) => {
        one.rotation.z = Math.sin(seconds * 1.6 + i * 0.9 + corner) * 0.13;
        one.rotation.y = Math.sin(seconds * 0.8 + i * 1.3 + corner) * 0.3;
      });
  }

  /** Where a kite of a village is; `null` when there is no such kite. */
  kite(corner: number, i: number): Vector3 | null {
    return this.#lofts.get(corner)?.kites[i]?.getWorldPosition(new Vector3()) ?? null;
  }

  dispose() {
    this.group.removeFromParent();
    for (const { own } of this.#lying.values()) own();
    for (const { sign } of this.#lofts.values()) {
      sign.material.map?.dispose();
      sign.material.dispose();
    }
    for (const shape of this.#shapes.values()) shape.dispose();
    this.#back?.map?.dispose();
    for (const material of [this.#glow, this.#cloth, this.#back]) material?.dispose();
  }
}
